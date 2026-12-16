package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import kr.ac.khu.graffiti.user.User;
import org.junit.jupiter.api.Test;

/** W-05, 19 AC-22: many presses at once never take a guest past three wishes. */
class WishConcurrencyIT extends WishWebTest {

    @Test
    void fiveAtOnceFromAGuestWithTwoAddExactlyOne() throws Exception {
        User user = guest();
        created(user, "하나");
        created(user, "둘");
        ExecutorService pool = Executors.newFixedThreadPool(5);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            int n = i;
            results.add(pool.submit(() -> {
                go.await();
                return create(user, "동시 " + n).andReturn().getResponse().getStatus();
            }));
        }
        go.countDown();
        List<Integer> codes = new ArrayList<>();
        for (Future<Integer> f : results) {
            codes.add(f.get(30, TimeUnit.SECONDS));
        }
        pool.shutdown();

        assertThat(codes).filteredOn(c -> c == 201).hasSize(1);
        assertThat(codes).filteredOn(c -> c == 409).hasSize(4);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish WHERE user_id = ?", Integer.class, user.getId()))
                .isEqualTo(3);
    }
}
