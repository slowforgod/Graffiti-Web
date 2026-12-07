package kr.ac.khu.graffiti.realtime;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import kr.ac.khu.graffiti.doodle.DoodleLikesChanged;
import org.junit.jupiter.api.Test;

class LikeRelayTest {

    private record Sent(long pageId, int chunk, Object event) {
    }

    @Test
    void theNewCountGoesToEveryChunkOfTheDoodleWithoutWhoLikedIt() throws Exception {
        List<Sent> sent = new ArrayList<>();
        Broadcaster broadcaster = new Broadcaster() {
            @Override
            public void toChunk(long pageId, int chunk, Object event) {
                sent.add(new Sent(pageId, chunk, event));
            }

            @Override
            public void toMeta(long pageId, Object event) {
                throw new AssertionError("meta");
            }

            @Override
            public void toUser(long userId, Object event) {
                throw new AssertionError("user");
            }
        };

        new LikeRelay(broadcaster).onLikes(new DoodleLikesChanged(7, 42, 3, List.of(0, 1)));

        assertThat(sent).extracting(Sent::chunk).containsExactly(0, 1);
        assertThat(sent).allSatisfy(s -> assertThat(s.pageId()).isEqualTo(7));
        assertThat(new ObjectMapper().writeValueAsString(sent.get(0).event()))
                .isEqualTo("{\"type\":\"doodle:likes\",\"id\":\"42\",\"likes\":3}");
    }
}
