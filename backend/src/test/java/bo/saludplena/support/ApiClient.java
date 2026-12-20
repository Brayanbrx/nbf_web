package bo.saludplena.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.json.JsonMapper;

/** Se comporta como el navegador: guarda cookies y devuelve el token CSRF en la cabecera. */
public class ApiClient {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger NEXT_IP = new AtomicInteger(1);

    public record Result(MockHttpServletResponse response, String body) {

        public Result expect(int status) {
            assertThat(response.getStatus()).as(body).isEqualTo(status);
            return this;
        }

        public Result expect(int status, String code) {
            expect(status);
            assertThat(this.<String>json("$.code")).isEqualTo(code);
            return this;
        }

        public <T> T json(String path) {
            return JsonPath.read(body, path);
        }
    }

    private final MockMvc mvc;
    private final String ip;
    private final Map<String, Cookie> cookies = new LinkedHashMap<>();
    private final Map<String, String> nextHeaders = new LinkedHashMap<>();
    private boolean sendCsrf = true;

    public ApiClient(MockMvc mvc) {
        this.mvc = mvc;
        int n = NEXT_IP.getAndIncrement();
        this.ip = "10." + (n >> 16 & 255) + "." + (n >> 8 & 255) + "." + (n & 255);
        get("/api/v1/auth/csrf").expect(204);
    }

    public ApiClient withoutCsrf() {
        sendCsrf = false;
        return this;
    }

    /** Solo para la próxima petición. */
    public ApiClient header(String name, String value) {
        nextHeaders.put(name, value);
        return this;
    }

    public Cookie cookie(String name) {
        return cookies.get(name);
    }

    public void setCookie(Cookie cookie) {
        cookies.put(cookie.getName(), cookie);
    }

    public Result get(String path) {
        return send(HttpMethod.GET, path, null);
    }

    public Result post(String path, Object body) {
        return send(HttpMethod.POST, path, body);
    }

    public Result put(String path, Object body) {
        return send(HttpMethod.PUT, path, body);
    }

    public Result patch(String path, Object body) {
        return send(HttpMethod.PATCH, path, body);
    }

    public Result delete(String path) {
        return send(HttpMethod.DELETE, path, null);
    }

    /** Sube un archivo como lo haría el formulario de imágenes del panel. */
    public Result upload(String purpose, String fileName, byte[] content) {
        return perform(HttpMethod.POST, MockMvcRequestBuilders.multipart("/api/v1/admin/media")
                .file(new MockMultipartFile("file", fileName, "image/jpeg", content))
                .param("purpose", purpose));
    }

    public Result workbook(String fileName, byte[] content) {
        return perform(HttpMethod.POST, MockMvcRequestBuilders.multipart("/api/v1/admin/imports")
                .file(new MockMultipartFile("file", fileName, "application/octet-stream", content)));
    }

    public Result photoZip(String brandId, byte[] content) {
        return perform(HttpMethod.POST, MockMvcRequestBuilders.multipart("/api/v1/admin/imports/photos")
                .file(new MockMultipartFile("file", "fotos.zip", "application/zip", content))
                .param("brandId", brandId));
    }

    public Result send(HttpMethod method, String path, Object body) {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(method, path);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body));
        }
        return perform(method, request);
    }

    private Result perform(HttpMethod method, AbstractMockHttpServletRequestBuilder<?> request) {
        try {
            request.with(r -> {
                r.setRemoteAddr(ip);
                return r;
            });
            nextHeaders.forEach(request::header);
            nextHeaders.clear();
            if (!cookies.isEmpty()) {
                request.cookie(cookies.values().toArray(Cookie[]::new));
            }
            Cookie csrf = cookies.get("XSRF-TOKEN");
            if (sendCsrf && csrf != null && method != HttpMethod.GET) {
                request.header("X-XSRF-TOKEN", csrf.getValue());
            }
            MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
            for (Cookie cookie : response.getCookies()) {
                if (cookie.getMaxAge() == 0) {
                    cookies.remove(cookie.getName());
                } else {
                    cookies.put(cookie.getName(), cookie);
                }
            }
            return new Result(response, response.getContentAsString(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
