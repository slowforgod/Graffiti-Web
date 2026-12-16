package kr.ac.khu.graffiti.wish;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import kr.ac.khu.graffiti.auth.Access;
import kr.ac.khu.graffiti.auth.AuthUser;
import kr.ac.khu.graffiti.auth.CurrentUser;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The four admin features of the wish tree (W-11, christmas API.md §4): the list, hiding and restoring with
 * their record, the export, and the keyword upload. {@code /api/admin/**} is admin-only by path as well
 * ({@code ApiGuards.admin()}), and each handler asks for {@link Access#ADMIN} again (SEC-07).
 */
@RestController
class WishAdminController {

    private static final DateTimeFormatter FILE_TIME = DateTimeFormatter.ofPattern("yyyyMMdd-HHmm");

    record AdminWish(String id, String text, String status, boolean edited, Instant createdAt, Instant updatedAt) {
    }

    record AdminPage(int page, int size, long total, List<AdminWish> wishes) {
    }

    record Action(String action, Instant at, String actor) {
    }

    record Actions(List<Action> actions) {
    }

    record Status(String id, String status) {
    }

    record Exported(String id, String text) {
    }

    record Export(String format, Instant exportedAt, int count, List<Exported> wishes) {
    }

    record ReportBody(WishController.Report report) {
    }

    private final WishStore store;
    private final WishBoard board;
    private final WishProperties props;
    private final KeywordReportParser parser;
    private final ObjectMapper json;
    private final Clock clock;

    WishAdminController(WishStore store, WishBoard board, WishProperties props, ObjectMapper json, Clock clock) {
        this.store = store;
        this.board = board;
        this.props = props;
        this.parser = new KeywordReportParser(props.keywords().maxKeywords(), props.keywords().keywordMaxLength());
        this.json = json;
        this.clock = clock;
    }

    @GetMapping("/api/admin/wishes")
    AdminPage list(@CurrentUser(Access.ADMIN) AuthUser admin, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page) {
        if (page < 0) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", "page", "reason", "not_allowed"));
        }
        String query = q == null || q.isBlank() ? null : q;
        int size = props.adminPageSize();
        List<AdminWish> wishes = store.adminPage(query, page, size).stream()
                .map(w -> new AdminWish(Long.toString(w.id()), w.text(), w.status().name(), w.editedAt() != null,
                        w.createdAt(), w.updatedAt()))
                .toList();
        return new AdminPage(page, size, store.adminCount(query), wishes);
    }

    @GetMapping("/api/admin/wishes/{id}/actions")
    Actions actions(@CurrentUser(Access.ADMIN) AuthUser admin, @PathVariable String id) {
        long wishId = WishController.id(id);
        if (store.find(wishId).isEmpty()) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        return new Actions(store.actions(wishId).stream().map(a -> new Action(a.action(), a.at(), a.actor())).toList());
    }

    @PostMapping("/api/admin/wishes/{id}/hide")
    Status hide(@CurrentUser(Access.ADMIN) AuthUser admin, @PathVariable String id) {
        return change(admin, id, WishStore.Status.ACTIVE, WishStore.Status.HIDDEN);
    }

    @PostMapping("/api/admin/wishes/{id}/restore")
    Status restore(@CurrentUser(Access.ADMIN) AuthUser admin, @PathVariable String id) {
        return change(admin, id, WishStore.Status.HIDDEN, WishStore.Status.ACTIVE);
    }

    /** Only the number and the text of each hanging wish (W-10, christmas API.md §5.1). */
    @GetMapping("/api/admin/wishes/export")
    ResponseEntity<byte[]> export(@CurrentUser(Access.ADMIN) AuthUser admin) throws JsonProcessingException {
        Instant now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
        List<Exported> wishes = store.hanging().stream()
                .map(w -> new Exported(Long.toString(w.id()), w.text())).toList();
        byte[] body = json.writerWithDefaultPrettyPrinter()
                .writeValueAsBytes(new Export("wish-export/1", now, wishes.size(), wishes));
        String file = "wishes-" + FILE_TIME.format(now.atZone(WishService.KOREA)) + ".json";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file + "\"")
                .contentType(new MediaType(MediaType.APPLICATION_JSON, StandardCharsets.UTF_8))
                .body(body);
    }

    @PostMapping("/api/admin/wishes/keywords/preview")
    ReportBody preview(@CurrentUser(Access.ADMIN) AuthUser admin, @RequestBody(required = false) String body) {
        return new ReportBody(view(parse(body)));
    }

    @PostMapping("/api/admin/wishes/keywords")
    @ResponseStatus(HttpStatus.CREATED)
    ReportBody upload(@CurrentUser(Access.ADMIN) AuthUser admin, @RequestBody(required = false) String body)
            throws JsonProcessingException {
        KeywordReportParser.Report report = parse(body);
        store.saveReport(report, json.writeValueAsString(report.keywords()), admin.id(), clock.instant());
        return new ReportBody(view(report));
    }

    private KeywordReportParser.Report parse(String body) {
        if (body != null && body.getBytes(StandardCharsets.UTF_8).length > props.keywords().maxFileBytes()) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "키워드 결과 파일이 너무 커요.", null);
        }
        return parser.parse(body == null ? "" : body, clock.instant(), props.opensAt().toInstant());
    }

    private static WishController.Report view(KeywordReportParser.Report report) {
        return new WishController.Report(report.asOf(), report.total(), report.keywords().stream()
                .map(k -> new WishController.Keyword(k.keyword(), k.count())).toList());
    }

    private Status change(AuthUser admin, String id, WishStore.Status from, WishStore.Status to) {
        long wishId = WishController.id(id);
        if (store.find(wishId).isEmpty()) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        if (!store.changeStatus(wishId, from, to, admin.id(), clock.instant())) {
            throw new ApiException(ErrorCode.STATE_CONFLICT);
        }
        board.invalidate();
        return new Status(Long.toString(wishId), to.name());
    }
}
