package kr.ac.khu.graffiti.doodle;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import kr.ac.khu.graffiti.auth.Access;
import kr.ac.khu.graffiti.auth.AuthUser;
import kr.ac.khu.graffiti.auth.CurrentUser;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Likes (API.md §3a, D-49). Liking needs an author (signed in, consented, not banned); the list of one's own
 * likes needs a login. Who liked a doodle is never returned (SEC-13). No request body; the per-user write
 * limit of {@code ApiGuards} covers PUT and DELETE (SEC-08).
 */
@RestController
class LikeController {

    private static final Pattern ID = Pattern.compile("[1-9][0-9]{0,18}");

    record LikeResponse(String id, int likes, boolean liked) {
    }

    record MyLikesResponse(String pageId, List<String> doodleIds) {
    }

    private final LikeService service;

    LikeController(LikeService service) {
        this.service = service;
    }

    @PutMapping("/api/doodles/{doodleId}/like")
    LikeResponse like(@CurrentUser(Access.AUTHOR) AuthUser user, @PathVariable String doodleId) {
        return response(service.like(user.id(), parseId(doodleId, "doodleId")));
    }

    @DeleteMapping("/api/doodles/{doodleId}/like")
    LikeResponse unlike(@CurrentUser(Access.AUTHOR) AuthUser user, @PathVariable String doodleId) {
        return response(service.unlike(user.id(), parseId(doodleId, "doodleId")));
    }

    @GetMapping("/api/me/likes")
    MyLikesResponse mine(@CurrentUser(Access.LOGIN) AuthUser user, @RequestParam(required = false) String pageId) {
        long page = parseId(pageId, "pageId");
        List<String> ids = service.mine(user.id(), page).stream().map(id -> Long.toString(id)).toList();
        return new MyLikesResponse(Long.toString(page), ids);
    }

    private static LikeResponse response(LikeService.Result r) {
        return new LikeResponse(Long.toString(r.doodleId()), r.likes(), r.liked());
    }

    private static long parseId(String value, String field) {
        if (value == null || value.isEmpty()) {
            throw invalid(field, "required");
        }
        if (!ID.matcher(value).matches()) {
            throw invalid(field, "not_a_number");
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw invalid(field, "not_a_number");
        }
    }

    private static ApiException invalid(String field, String reason) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", field, "reason", reason));
    }
}
