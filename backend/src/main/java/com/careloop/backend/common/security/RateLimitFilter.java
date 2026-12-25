package com.careloop.backend.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory sliding-window rate limiter protecting auth and sensitive privacy/AI endpoints.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;

    @org.springframework.beans.factory.annotation.Value("${careloop.security.rate-limit.auth-per-minute:60}")
    private int authLimit;

    @org.springframework.beans.factory.annotation.Value("${careloop.security.rate-limit.sensitive-per-minute:120}")
    private int sensitiveLimit;

    private final Map<String, Deque<Long>> requestWindows = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String path = request.getRequestURI();
        Integer limit = resolveLimit(path);
        if (limit == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientKey = request.getRemoteAddr() + ":" + resolveBucket(path);
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = requestWindows.computeIfAbsent(clientKey, k -> new ArrayDeque<>());

        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= limit) {
                response.setStatus(429);
                response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                String safePath = path.replaceAll("[\\x00-\\x1F\\x7F\"\\\\]", "");
                response.getWriter().write("""
                        {
                          "type": "https://api.careloop.com/errors/rate-limit-exceeded",
                          "title": "Too Many Requests",
                          "status": 429,
                          "detail": "Rate limit exceeded. Please wait before retrying.",
                          "instance": "%s",
                          "timestamp": "%s"
                        }
                        """.formatted(safePath, Instant.now().toString()));
                return;
            }
            timestamps.addLast(now);
        }

        filterChain.doFilter(request, response);
    }

    private Integer resolveLimit(String path) {
        if (path.startsWith("/api/v1/auth/")) {
            return authLimit;
        }
        if (path.startsWith("/api/v1/patients/me/export")
                || path.startsWith("/api/v1/patients/me/fhir-export")
                || path.startsWith("/api/v1/assistant/ask")) {
            return sensitiveLimit;
        }
        return null;
    }

    private String resolveBucket(String path) {
        if (path.startsWith("/api/v1/auth/")) {
            return "auth";
        }
        return "sensitive";
    }
}
