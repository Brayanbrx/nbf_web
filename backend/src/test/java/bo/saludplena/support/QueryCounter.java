package bo.saludplena.support;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.sql.DataSource;
import org.springframework.beans.factory.config.BeanPostProcessor;

/** Anota las consultas enviadas a la base, para detectar las que crecen con el número de resultados. */
public class QueryCounter implements BeanPostProcessor {

    private final List<String> queries = new CopyOnWriteArrayList<>();

    public List<String> during(Runnable action) {
        queries.clear();
        action.run();
        return List.copyOf(queries);
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        return bean instanceof DataSource target ? proxy(DataSource.class, target) : bean;
    }

    private <T> T proxy(Class<T> type, T target) {
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type},
                (proxy, method, args) -> invoke(target, method, args)));
    }

    private Object invoke(Object target, Method method, Object[] args) throws Throwable {
        // Las de la sesión HTTP dependen del momento, no de la operación medida.
        if (method.getName().equals("prepareStatement") && !((String) args[0]).contains("SPRING_SESSION")) {
            // Las listas «IN (?, ?)» cambian de largo con los resultados, pero siguen siendo una consulta.
            queries.add(((String) args[0]).replaceAll("\\(\\?(, \\?)*\\)", "(?)"));
        }
        try {
            Object result = method.invoke(target, args);
            return result instanceof Connection connection && method.getName().equals("getConnection")
                    ? proxy(Connection.class, connection) : result;
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }
}
