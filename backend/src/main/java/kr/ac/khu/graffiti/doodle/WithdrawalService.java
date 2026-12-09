package kr.ac.khu.graffiti.doodle;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletionException;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import kr.ac.khu.graffiti.page.PageCommand;
import kr.ac.khu.graffiti.page.PageCommandProcessor;
import kr.ac.khu.graffiti.page.PageReader;
import kr.ac.khu.graffiti.page.PageSnapshot;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Withdrawal (D-63): deletes the user and all their rows. Their doodles of the current page are read and their
 * footprints rebuilt here, outside the queue (INV-02); the deletion and the cell changes run in the queue (INV-01).
 */
@Service
public class WithdrawalService {

    private static final Logger log = LoggerFactory.getLogger(WithdrawalService.class);

    // A post or a page turn between the read and the queue makes the queue refuse; read again a few times.
    private static final int ATTEMPTS = 3;

    private final MyDoodleQuery query;
    private final PageReader pages;
    private final PageCommandProcessor processor;
    private final ObjectMapper json;

    WithdrawalService(MyDoodleQuery query, PageReader pages, PageCommandProcessor processor, ObjectMapper json) {
        this.query = query;
        this.pages = pages;
        this.processor = processor;
        this.json = json;
    }

    public void withdraw(long userId) {
        for (int attempt = 1; ; attempt++) {
            try {
                await(command(userId));
                log.info("User {} withdrew", userId);
                return;
            } catch (ApiException e) {
                if (e.code() != ErrorCode.STATE_CONFLICT || attempt == ATTEMPTS) {
                    throw e;
                }
            }
        }
    }

    private PageCommand.WithdrawUser command(long userId) {
        PageSnapshot page = pages.current();
        List<Long> ids = query.mine(userId, page.id()).stream().map(MyDoodleQuery.Mine::id).toList();
        if (ids.isEmpty()) {
            return new PageCommand.WithdrawUser(page.id(), userId, List.of());
        }
        Map<Long, List<Integer>> chunks = query.chunks(ids);
        List<PageCommand.Removal> removals = query.stored(ids).stream()
                .map(r -> new PageCommand.Removal(r.id(), StoredFootprint.of(r.kind(), r.payload(), r.x(), r.y(),
                        r.w(), r.h(), page.geometry(), json), chunks.getOrDefault(r.id(), List.of())))
                .toList();
        return new PageCommand.WithdrawUser(page.id(), userId, removals);
    }

    private <R> R await(PageCommand<R> command) {
        try {
            return processor.submit(command).join();
        } catch (CompletionException e) {
            if (e.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            throw e;
        }
    }
}
