package com.careloop.backend.auth.controller;

import com.careloop.backend.auth.dto.AuthResponse;
import com.careloop.backend.auth.dto.LoginRequest;
import com.careloop.backend.auth.dto.RegisterRequest;
import com.careloop.backend.auth.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Registration, login, rotating HttpOnly refresh token, and logout")
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "careloop_refresh_token";

    private final AuthService authService;

    @Value("${careloop.security.cookie-secure:false}")
    private boolean cookieSecure;

    @Value("${careloop.security.allowed-origins:http://localhost:3000}")
    private String allowedOriginsRaw;

    @PostMapping("/register")
    @Operation(summary = "Register a new user and receive JWT + HttpOnly rotating refresh cookie")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest) {
        AuthService.AuthResult result = authService.register(request, httpRequest.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(result.rawRefreshToken(), Duration.ofDays(7)).toString())
                .body(result.response());
    }

    @PostMapping("/login")
    @Operation(summary = "Login and receive 15m JWT access token + HttpOnly SameSite=Strict refresh cookie")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest) {
        AuthService.AuthResult result = authService.login(request, httpRequest.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(result.rawRefreshToken(), Duration.ofDays(7)).toString())
                .body(result.response());
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token cookie and issue a fresh 15m JWT access token")
    public ResponseEntity<AuthResponse> refresh(HttpServletRequest httpRequest) {
        verifyCookieOrigin(httpRequest);
        String rawRefreshToken = extractRefreshCookie(httpRequest);
        AuthService.AuthResult result = authService.refresh(rawRefreshToken, httpRequest.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(result.rawRefreshToken(), Duration.ofDays(7)).toString())
                .body(result.response());
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke refresh token and clear refresh cookie")
    public ResponseEntity<Map<String, String>> logout(
            @AuthenticationPrincipal UserDetails userDetails,
            HttpServletRequest httpRequest) {
        verifyCookieOrigin(httpRequest);
        String rawRefreshToken = extractRefreshCookie(httpRequest);
        String actorEmail = userDetails != null ? userDetails.getUsername() : null;
        authService.logout(rawRefreshToken, actorEmail, httpRequest.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie("", Duration.ZERO).toString())
                .body(Map.of("status", "logged_out"));
    }

    private ResponseCookie buildRefreshCookie(String value, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/api/v1/auth")
                .maxAge(maxAge)
                .build();
    }

    private String extractRefreshCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        return Arrays.stream(cookies)
                .filter(c -> REFRESH_COOKIE_NAME.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }

    private void verifyCookieOrigin(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            List<String> allowed = Arrays.stream(allowedOriginsRaw.split(","))
                    .map(String::trim)
                    .toList();
            if (!allowed.contains(origin)) {
                throw new AccessDeniedException("Cross-site cookie request blocked.");
            }
        }
    }
}
