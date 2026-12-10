package kr.ac.khu.graffiti.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * An account: a Google account (admins, D-68) or a guest with no subject and no email. The email is only for
 * admins (D-22) and never leaves the server otherwise.
 */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private AccountKind kind;

    private String googleSub;

    private String email;

    private String nickname;

    @Column(columnDefinition = "CHAR(7)")
    private String cursorColor;

    @Enumerated(EnumType.STRING)
    private Role role;

    @Column(columnDefinition = "DATETIME(3)")
    private Instant privacyConsentedAt;

    @Column(columnDefinition = "DATETIME(3)")
    private Instant bannedAt;

    private String banReason;

    @Column(columnDefinition = "DATETIME(3)")
    private Instant lastPostedAt;

    @Column(columnDefinition = "DATETIME(3)")
    private Instant createdAt;

    protected User() {
    }

    User(String googleSub, String email, String nickname, String cursorColor, Role role, Instant createdAt) {
        this.kind = AccountKind.GOOGLE;
        this.googleSub = googleSub;
        this.email = email;
        this.nickname = nickname;
        this.cursorColor = cursorColor;
        this.role = role;
        this.createdAt = createdAt;
    }

    /** A guest (D-68): no Google account, and starting it was its consent to the notice. */
    static User guest(String nickname, String cursorColor, Instant now) {
        User user = new User(null, null, nickname, cursorColor, Role.USER, now);
        user.kind = AccountKind.GUEST;
        user.privacyConsentedAt = now;
        return user;
    }

    public Long getId() {
        return id;
    }

    public AccountKind getKind() {
        return kind;
    }

    public boolean isGuest() {
        return kind == AccountKind.GUEST;
    }

    public String getGoogleSub() {
        return googleSub;
    }

    public String getEmail() {
        return email;
    }

    public String getNickname() {
        return nickname;
    }

    public String getCursorColor() {
        return cursorColor;
    }

    public Role getRole() {
        return role;
    }

    public Instant getPrivacyConsentedAt() {
        return privacyConsentedAt;
    }

    public Instant getBannedAt() {
        return bannedAt;
    }

    public Instant getLastPostedAt() {
        return lastPostedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public boolean hasConsented() {
        return privacyConsentedAt != null;
    }

    public boolean isBanned() {
        return bannedAt != null;
    }

    /** A new account of a Google account that was banned when it withdrew stays banned (D-65). */
    void carryBan(Instant at, String reason) {
        this.bannedAt = at;
        this.banReason = reason;
    }

    void changeRole(Role newRole) {
        this.role = newRole;
    }

    /** Records the first consent only; later calls keep the original time. */
    public void consent(Instant now) {
        if (privacyConsentedAt == null) {
            privacyConsentedAt = now;
        }
    }
}
