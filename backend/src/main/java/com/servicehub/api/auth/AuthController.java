package com.servicehub.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Cookie;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.WebUtils;

@RestController
@RequestMapping("/api/auth")
@Profile("!local")
class AuthController {
    private static final String REFRESH_COOKIE = "servicehub_refresh";
    private static final String SECURE_REFRESH_COOKIE = "__Host-servicehub_refresh";
    private final AuthService auth;
    private final Clock clock;
    private final boolean secureCookies;

    AuthController(AuthService auth, Clock clock,
                   @Value("${app.auth.secure-cookies:true}") boolean secureCookies) {
        this.auth = auth;
        this.clock = clock;
        this.secureCookies = secureCookies;
    }

    @GetMapping("/csrf")
    ResponseEntity<AuthDtos.CsrfResponse> csrf(CsrfToken token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AuthDtos.CsrfResponse(token.getHeaderName(), token.getToken()));
    }

    @PostMapping("/register")
    @SecurityRequirement(name = "csrfHeader")
    ResponseEntity<AuthDtos.UserProfile> register(@Valid @RequestBody AuthDtos.RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(auth.register(request));
    }

    @PostMapping("/login")
    @SecurityRequirement(name = "csrfHeader")
    ResponseEntity<AuthDtos.TokenResponse> login(@Valid @RequestBody AuthDtos.LoginRequest request,
                                                 HttpServletRequest servletRequest) {
        return session(auth.login(request, servletRequest.getRemoteAddr()));
    }

    @PostMapping("/refresh")
    @SecurityRequirement(name = "csrfHeader")
    ResponseEntity<AuthDtos.TokenResponse> refresh(HttpServletRequest request) {
        return session(auth.refresh(refreshToken(request)));
    }

    @PostMapping("/logout")
    @SecurityRequirement(name = "csrfHeader")
    ResponseEntity<Void> logout(HttpServletRequest request) {
        auth.logout(refreshToken(request));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
    }

    @GetMapping("/me")
    @SecurityRequirement(name = "bearerAuth")
    ResponseEntity<AuthDtos.UserProfile> me(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.me(UUID.fromString(jwt.getSubject())));
    }

    private ResponseEntity<AuthDtos.TokenResponse> session(AuthService.Session session) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,
                        cookie(session.refreshToken(), Duration.between(clock.instant(), session.expiresAt())).toString())
                .body(session.response());
    }

    private ResponseCookie cookie(String value, Duration lifetime) {
        return ResponseCookie.from(cookieName(), value).httpOnly(true).secure(secureCookies)
                .sameSite("Lax").path(secureCookies ? "/" : "/api/auth").maxAge(lifetime).build();
    }

    private String cookieName() {
        return secureCookies ? SECURE_REFRESH_COOKIE : REFRESH_COOKIE;
    }

    private String refreshToken(HttpServletRequest request) {
        Cookie cookie = WebUtils.getCookie(request, cookieName());
        return cookie == null ? null : cookie.getValue();
    }
}
