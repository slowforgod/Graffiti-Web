package kr.ac.khu.graffiti.page;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import kr.ac.khu.graffiti.support.MutableClock;
import org.springframework.context.ApplicationContext;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Test support: starts a test on a new, empty ACTIVE page created "now". Spring contexts of one
 * test run share the database, so another context may have turned the page meanwhile; recovering
 * first makes this context's queue agree with the database before the page is ended.
 */
public final class FreshPage {

    private FreshPage() {
    }

    /** Runs the startup recovery again, as after a restart (D-25). */
    public static PageSnapshot recover(ApplicationContext context) {
        return context.getBean(PageBootstrap.class).recover();
    }

    public static PageSnapshot start(ApplicationContext context, MutableClock clock) {
        return turn(context, clock, recover(context));
    }

    /**
     * Ends the current page and returns the new one. Only a countdown ends a page (D-69), so a page
     * without one gets its countdown started in the database first, the way 70% would start it, and
     * the queue reloads the row before the clock moves past the end.
     */
    public static PageSnapshot turn(ApplicationContext context, MutableClock clock) {
        PageSnapshot current = context.getBean(PageCommandProcessor.class)
                .submit(new PageCommand.GetPageSnapshot()).join();
        return turn(context, clock, current);
    }

    private static PageSnapshot turn(ApplicationContext context, MutableClock clock, PageSnapshot current) {
        if (current.scheduledEndAt() == null) {
            Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
            Instant endAt = PageLifecycle.scheduledEnd(now, current.rules());
            long id = current.id();
            context.getBean(TransactionTemplate.class).executeWithoutResult(
                    s -> context.getBean(PageRepository.class).startCountdown(id, now, endAt));
            current = recover(context);
        }
        clock.set(current.scheduledEndAt().plusSeconds(1));
        return context.getBean(PageCommandProcessor.class).submit(new PageCommand.EndPage(current.id())).join();
    }
}
