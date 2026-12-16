package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import kr.ac.khu.graffiti.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** The wish API against MySQL (christmas API.md §2–§3; 19 AC-7..AC-11, AC-13..AC-15, AC-21..AC-30, AC-33, AC-38). */
class WishApiIT extends WishWebTest {

    @Test
    void seasonTellsTheBrowserTheScheduleAndTheNumbers() throws Exception {
        mvc.perform(get("/api/wishes/season"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("OPEN"))
                .andExpect(jsonPath("$.opensAt").value("2026-12-16T21:00:00Z"))
                .andExpect(jsonPath("$.closesAt").value("2026-12-31T15:00:00Z"))
                .andExpect(jsonPath("$.rootRedirect").value(true))
                .andExpect(jsonPath("$.maxLength").value(50))
                .andExpect(jsonPath("$.maxPerGuest").value(3))
                .andExpect(jsonPath("$.pollIntervalSec").value(10))
                .andExpect(jsonPath("$.tree.baseHeightCm").value(100))
                .andExpect(jsonPath("$.tree.stepCm").value(10))
                .andExpect(jsonPath("$.tree.cardsPerStep").value(5));
    }

    // AC-1, AC-2: / stays on the graffiti board until the opening.
    @Test
    void theRootRedirectStartsOnlyAtTheOpening() throws Exception {
        clock.set(OPENS.minusMillis(1));
        mvc.perform(get("/api/wishes/season"))
                .andExpect(jsonPath("$.phase").value("BEFORE"))
                .andExpect(jsonPath("$.rootRedirect").value(false));
        clock.set(OPENS);
        mvc.perform(get("/api/wishes/season")).andExpect(jsonPath("$.rootRedirect").value(true));
    }

    // AC-7, AC-8, AC-9, AC-11.
    @Test
    void checksTheTextOnTheServer() throws Exception {
        User user = guest();
        create(user, "").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.details.field").value("text"))
                .andExpect(jsonPath("$.error.details.reason").value("BLANK"));
        create(user, " 　 ").andExpect(jsonPath("$.error.details.reason").value("BLANK"));
        create(user, "가".repeat(51)).andExpect(jsonPath("$.error.details.reason").value("TOO_LONG"));
        create(user, "가족\n건강").andExpect(jsonPath("$.error.details.reason").value("CONTROL_CHAR"));
        create(user, "a" + "́".repeat(600)).andExpect(jsonPath("$.error.details.reason")
                .value("TOO_MANY_CODE_POINTS"));
        String family = "👨‍👩‍👧";
        create(user, family.repeat(51)).andExpect(jsonPath("$.error.details.reason").value("TOO_LONG"));

        create(user, "  " + "가".repeat(50) + " ").andExpect(status().isCreated())
                .andExpect(jsonPath("$.text").value("가".repeat(50)))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        create(user, family.repeat(50)).andExpect(status().isCreated());
    }

    // SEC-02, AC-35: unknown fields, an author in the body, or no body are refused.
    @Test
    void refusesAnythingButTheText() throws Exception {
        User user = guest();
        for (String body : new String[] {"{\"text\":\"a\",\"userId\":1}", "{\"text\":1}", "{}", "[]", "x", ""}) {
            mvc.perform(as(user, withCsrf(post("/api/wishes"))).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish", Integer.class)).isZero();
    }

    // AC-13..AC-15.
    @Test
    void theTreeGrowsTenCentimetresEveryFiveHangingCards() throws Exception {
        tree().andExpect(jsonPath("$.heightCm").value(100)).andExpect(jsonPath("$.count").value(0));
        hang(4);
        tree().andExpect(jsonPath("$.heightCm").value(100));
        User fifth = guest();
        String id = created(fifth, "다섯 번째");
        tree().andExpect(jsonPath("$.heightCm").value(110)).andExpect(jsonPath("$.count").value(5));

        remove(fifth, id).andExpect(status().isNoContent());
        tree().andExpect(jsonPath("$.heightCm").value(100));

        String again = created(fifth, "다시 다섯 번째");
        tree().andExpect(jsonPath("$.heightCm").value(110));
        hide(again);
        tree().andExpect(jsonPath("$.heightCm").value(100)).andExpect(jsonPath("$.count").value(4));
    }

    @Test
    void aHundredCardsMakeThreeMetres() throws Exception {
        hang(100);
        tree().andExpect(jsonPath("$.heightCm").value(300));
    }

    // AC-33: the tree lists hanging wishes in id order with no trace of who wrote them.
    @Test
    void theTreeShowsNoAuthor() throws Exception {
        User a = guest();
        User b = guest();
        String first = created(a, "첫 번째");
        String second = created(b, "두 번째");
        String hidden = created(b, "숨길 것");
        hide(hidden);
        String body = tree().andExpect(jsonPath("$.wishes.length()").value(2))
                .andExpect(jsonPath("$.wishes[0].id").value(first))
                .andExpect(jsonPath("$.wishes[1].id").value(second))
                .andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(body).get("wishes").get(0).fieldNames()).toIterable().containsExactly("id", "text");
        assertThat(body).doesNotContain(Long.toString(a.getId()) + ",").doesNotContain(a.getNickname());
    }

    // W-09: an unchanged tree answers 304 to the same ETag.
    @Test
    void anUnchangedTreeIsNotSentAgain() throws Exception {
        created(guest(), "하나");
        String etag = tree().andExpect(header().exists("ETag")).andReturn().getResponse().getHeader("ETag");
        mvc.perform(get("/api/wishes").header("If-None-Match", etag)).andExpect(status().isNotModified());
        created(guest(), "둘");
        mvc.perform(get("/api/wishes").header("If-None-Match", etag)).andExpect(status().isOk())
                .andExpect(header().string("ETag", not(etag)));
    }

    // AC-21, AC-23, AC-24.
    @Test
    void aGuestHangsThreeAndGetsAPlaceBackOnlyByDeleting() throws Exception {
        User user = guest();
        String one = created(user, "하나");
        String two = created(user, "둘");
        created(user, "셋");
        create(user, "넷").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("WISH_LIMIT_REACHED"))
                .andExpect(jsonPath("$.error.message").value("소원은 3개까지 걸 수 있어요."))
                .andExpect(jsonPath("$.error.details.limit").value(3));

        remove(user, one).andExpect(status().isNoContent());
        created(user, "다시 넷");

        hide(two);
        mine(user).andExpect(jsonPath("$.used").value(3)).andExpect(jsonPath("$.limit").value(3));
        create(user, "다섯").andExpect(status().isConflict());
        edit(user, two, "고침").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("WISH_HIDDEN"));
        remove(user, two).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("WISH_HIDDEN"));
    }

    @Test
    void mineListsHiddenOnesWithTheirStatus() throws Exception {
        User user = guest();
        String a = created(user, "보이는 것");
        String b = created(user, "숨길 것");
        hide(b);
        created(guest(), "남의 것");
        mine(user).andExpect(jsonPath("$.wishes.length()").value(2))
                .andExpect(jsonPath("$.wishes[0].id").value(a))
                .andExpect(jsonPath("$.wishes[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.wishes[1].id").value(b))
                .andExpect(jsonPath("$.wishes[1].status").value("HIDDEN"))
                .andExpect(jsonPath("$.wishes[1].text").value("숨길 것"));
        mvc.perform(get("/api/wishes/mine")).andExpect(status().isUnauthorized());
    }

    @Test
    void editingKeepsThePlaceAndChecksTheText() throws Exception {
        User user = guest();
        String first = created(user, "처음");
        created(guest(), "다음");
        edit(user, first, "고친 글").andExpect(status().isOk()).andExpect(jsonPath("$.text").value("고친 글"));
        edit(user, first, "가".repeat(51)).andExpect(status().isBadRequest());
        tree().andExpect(jsonPath("$.wishes[0].id").value(first))
                .andExpect(jsonPath("$.wishes[0].text").value("고친 글"));
        edit(user, "999999999", "없는 것").andExpect(status().isNotFound());
    }

    // AC-31.
    @Test
    void nobodyChangesSomeoneElsesWish() throws Exception {
        User owner = guest();
        String id = created(owner, "내 것");
        User other = guest();
        edit(other, id, "남이 고침").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        remove(other, id).andExpect(status().isForbidden());
        tree().andExpect(jsonPath("$.wishes[0].text").value("내 것"));
    }

    // AC-25, AC-26.
    @Test
    void twentyNewWishesAMinuteForEveryoneTogether() throws Exception {
        User refused = guest();
        create(refused, "").andExpect(status().isBadRequest());
        for (int i = 0; i < 20; i++) {
            create(i % 3 == 0 ? (refused = guest()) : refused, "소원 " + i).andExpect(status().isCreated());
        }
        create(guest(), "스물한 번째").andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("WISH_BUSY"))
                .andExpect(jsonPath("$.error.message").value("지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요"))
                .andExpect(jsonPath("$.error.details.retryAfterSec").value(60));
        clock.advance(Duration.ofMinutes(1));
        create(guest(), "다음 분").andExpect(status().isCreated());
    }

    @Test
    void aGuestAtTheLimitDoesNotUseUpTheMinute() throws Exception {
        User full = guest();
        for (int i = 0; i < 3; i++) {
            created(full, "꽉 참 " + i);
        }
        for (int i = 0; i < 30; i++) {
            create(full, "넘침").andExpect(status().isConflict());
        }
        for (int i = 0; i < 17; i++) {
            create(i % 3 == 0 ? (full = guest()) : full, "남은 자리 " + i).andExpect(status().isCreated());
        }
    }

    // AC-27, AC-30 (server side).
    @Test
    void nothingIsWrittenBeforeTheOpening() throws Exception {
        User user = guest();
        clock.set(OPENS);
        String id = created(user, "정각");
        clock.set(OPENS.minusMillis(1));
        create(user, "직전").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("WISH_NOT_OPEN"))
                .andExpect(jsonPath("$.error.message").value("아직 소원을 걸 수 없어요. 12월 17일 오전 6시에 열려요."));
        edit(user, id, "직전 고침").andExpect(jsonPath("$.error.code").value("WISH_NOT_OPEN"));
        remove(user, id).andExpect(jsonPath("$.error.code").value("WISH_NOT_OPEN"));
    }

    // AC-28, AC-29.
    @Test
    void afterTheCloseOnlyReadingAndDeletingYourOwn() throws Exception {
        User user = guest();
        clock.set(CLOSES.minusMillis(1));
        String keep = created(user, "마감 직전");
        String gone = created(user, "지울 것");
        edit(user, keep, "마감 직전 고침").andExpect(status().isOk());
        clock.set(CLOSES);
        create(user, "정각").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("WISH_CLOSED"));
        edit(user, keep, "정각 고침").andExpect(jsonPath("$.error.code").value("WISH_CLOSED"));
        remove(user, gone).andExpect(status().isNoContent());
        tree().andExpect(jsonPath("$.count").value(1));
        mine(user).andExpect(jsonPath("$.wishes[0].text").value("마감 직전 고침"));
        keywords(user).andExpect(status().isOk());
        mvc.perform(get("/api/wishes/season")).andExpect(jsonPath("$.phase").value("CLOSED"));
    }

    // AC-38.
    @Test
    void keywordsAreForPeopleWithAHangingWish() throws Exception {
        mvc.perform(get("/api/wishes/keywords")).andExpect(status().isUnauthorized());
        User none = guest();
        keywords(none).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("WISH_KEYWORDS_LOCKED"))
                .andExpect(jsonPath("$.error.message").value("소원을 걸면 모두의 소원 키워드를 볼 수 있어요"));

        User hiddenOnly = guest();
        hide(created(hiddenOnly, "숨겨질 것"));
        keywords(hiddenOnly).andExpect(jsonPath("$.error.code").value("WISH_KEYWORDS_LOCKED"));

        User hanging = guest();
        created(hanging, "걸린 것");
        keywords(hanging).andExpect(status().isOk()).andExpect(jsonPath("$.report").isEmpty());

        Instant asOf = clock.instant().minusSeconds(60);
        jdbc.update("INSERT INTO wish_keyword_report (as_of, total, keywords, created_at) VALUES (?, 2, ?, ?)",
                java.sql.Timestamp.from(asOf), "[{\"keyword\":\"취업\",\"count\":2},{\"keyword\":\"건강\",\"count\":1}]",
                java.sql.Timestamp.from(clock.instant()));
        keywords(hanging).andExpect(jsonPath("$.report.asOf").value(asOf.toString()))
                .andExpect(jsonPath("$.report.total").value(2))
                .andExpect(jsonPath("$.report.keywords[0].keyword").value("취업"))
                .andExpect(jsonPath("$.report.keywords[1].count").value(1));
    }

    private org.springframework.test.web.servlet.ResultActions tree() throws Exception {
        return mvc.perform(get("/api/wishes")).andExpect(status().isOk());
    }

    private org.springframework.test.web.servlet.ResultActions mine(User user) throws Exception {
        return mvc.perform(as(user, get("/api/wishes/mine"))).andExpect(status().isOk());
    }

    private org.springframework.test.web.servlet.ResultActions keywords(User user) throws Exception {
        return mvc.perform(as(user, get("/api/wishes/keywords")));
    }
}
