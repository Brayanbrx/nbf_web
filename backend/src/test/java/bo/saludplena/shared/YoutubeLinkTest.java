package bo.saludplena.shared;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class YoutubeLinkTest {

    private static final String WATCH = "https://www.youtube.com/watch?v=aB3_-xYz901";

    @ParameterizedTest
    @ValueSource(strings = {
            "https://www.youtube.com/watch?v=aB3_-xYz901",
            " https://youtu.be/aB3_-xYz901?si=rastreo&t=30 ",
            "youtube.com/watch?v=aB3_-xYz901&list=PL1",
            "https://m.youtube.com/watch?app=desktop&v=aB3_-xYz901",
            "https://www.youtube.com/embed/aB3_-xYz901",
            "https://www.youtube-nocookie.com/embed/aB3_-xYz901?rel=0",
            "https://www.youtube.com/live/aB3_-xYz901"})
    void everySharedFormBecomesTheSameLink(String link) {
        assertThat(YoutubeLink.canonical(link)).contains(WATCH);
    }

    @ParameterizedTest
    @CsvSource({"https://www.youtube.com/shorts/aB3_-xYz901?feature=share", "youtube.com/shorts/aB3_-xYz901"})
    void shortsKeepTheirVerticalFormat(String link) {
        assertThat(YoutubeLink.canonical(link)).contains("https://www.youtube.com/shorts/aB3_-xYz901");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "",
            "https://vimeo.com/123456789",
            "https://www.youtube.com/@micanal",
            "https://www.youtube.com/playlist?list=PL1",
            "https://www.youtube.com/watch?v=corto",
            "https://www.youtube.com/watch?v=aB3_-xYz9012",
            "https://evil.com/?u=https://youtu.be/aB3_-xYz901",
            "https://youtube.com.evil.com/watch?v=aB3_-xYz901",
            "javascript:alert(1)//youtu.be/aB3_-xYz901",
            "https://youtu.be/aB3_-xYz901\" onload=\"x"})
    void anythingElseIsRejected(String link) {
        assertThat(YoutubeLink.canonical(link)).isEmpty();
    }
}
