package com.careloop.backend.auth.service;

import com.careloop.backend.auth.dto.AuthResponse;
import com.careloop.backend.auth.dto.LoginRequest;
import com.careloop.backend.auth.dto.RegisterRequest;
import com.careloop.backend.auth.model.RefreshToken;
import com.careloop.backend.auth.repository.RefreshTokenRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.security.JwtTokenProvider;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final Set<String> VALID_ROLES = Set.of("PATIENT", "DOCTOR", "PHARMACIST", "ADMIN", "WALK_IN");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final ConsentRepository consentRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final AuthenticationManager authenticationManager;
    private final AuditService auditService;

    @Value("${jwt.refreshExpirationMs:604800000}")
    private long refreshExpirationMs;

    public record AuthResult(AuthResponse response, String rawRefreshToken) {
    }

    @Transactional
    public AuthResult register(RegisterRequest request, String ipAddress) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email is already registered.");
        }

        String normalizedRole = request.getRole().trim().toUpperCase();
        if (!VALID_ROLES.contains(normalizedRole)) {
            throw new BusinessRuleException("Role must be one of PATIENT, DOCTOR, PHARMACIST, ADMIN, WALK_IN.");
        }

        User user = User.builder()
                .email(request.getEmail())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .roleId(normalizedRole)
                .failedLoginAttempts(0)
                .accountLocked(false)
                .build();
        userRepository.save(user);

        if ("PATIENT".equals(normalizedRole) || "WALK_IN".equals(normalizedRole)) {
            Patient patient = Patient.builder()
                    .user(user)
                    .name(request.getName())
                    .age(30)
                    .phone("+91 99999 99999")
                    .allergies("None")
                    .conditions("None")
                    .routine("Morning & Evening")
                    .build();
            patientRepository.save(patient);
            consentRepository.save(Consent.builder()
                    .patient(patient)
                    .reminders(true)
                    .recording(false)
                    .careTeam(true)
                    .pharmacy(true)
                    .family(false)
                    .build());
        }

        auditService.log(request.getEmail(), normalizedRole, "REGISTER", "User", ipAddress);

        UserDetails userDetails = buildUserDetails(user);
        String accessToken = tokenProvider.generateToken(userDetails);
        String rawRefreshToken = issueRefreshToken(user);

        return new AuthResult(
                AuthResponse.builder()
                        .accessToken(accessToken)
                        .tokenType("Bearer")
                        .email(user.getEmail())
                        .role(user.getRoleId())
                        .build(),
                rawRefreshToken
        );
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public AuthResult login(LoginRequest request, String ipAddress) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));

        if (user.isAccountLocked()) {
            throw new IllegalArgumentException("Account is locked due to multiple failed login attempts.");
        }

        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
            );
            user.setFailedLoginAttempts(0);
            user.setLockTime(null);
            userRepository.save(user);

            UserDetails userDetails = (UserDetails) authentication.getPrincipal();
            String accessToken = tokenProvider.generateToken(userDetails);
            String rawRefreshToken = issueRefreshToken(user);

            auditService.log(user.getEmail(), user.getRoleId(), "LOGIN", "User", ipAddress);

            return new AuthResult(
                    AuthResponse.builder()
                            .accessToken(accessToken)
                            .tokenType("Bearer")
                            .email(user.getEmail())
                            .role(user.getRoleId())
                            .build(),
                    rawRefreshToken
            );
        } catch (Exception e) {
            user.setFailedLoginAttempts(user.getFailedLoginAttempts() + 1);
            if (user.getFailedLoginAttempts() >= 5) {
                user.setAccountLocked(true);
                user.setLockTime(OffsetDateTime.now());
            }
            userRepository.save(user);
            auditService.log(request.getEmail(), "UNKNOWN", "LOGIN_FAILED", "User", ipAddress);
            throw new IllegalArgumentException("Invalid email or password.");
        }
    }

    @Transactional(noRollbackFor = AccessDeniedException.class)
    public AuthResult refresh(String rawRefreshToken, String ipAddress) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new AccessDeniedException("Refresh token cookie is missing.");
        }

        String tokenHash = sha256(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new AccessDeniedException("Invalid refresh token."));

        if (existing.isRevoked()) {
            // Reuse detected: revoke all active refresh tokens for this user
            revokeAllUserTokens(existing.getUser());
            auditService.log(existing.getUser().getEmail(), existing.getUser().getRoleId(),
                    "REFRESH_TOKEN_REUSE_BLOCKED", "RefreshToken", ipAddress);
            throw new AccessDeniedException("Refresh token has already been rotated or revoked.");
        }

        if (existing.getExpiresAt().isBefore(OffsetDateTime.now())) {
            existing.setRevoked(true);
            refreshTokenRepository.save(existing);
            throw new AccessDeniedException("Refresh token has expired.");
        }

        User user = existing.getUser();
        if (user.isAccountLocked()) {
            throw new AccessDeniedException("Account is locked.");
        }

        String newRawToken = generateRandomToken();
        String newHash = sha256(newRawToken);

        existing.setRevoked(true);
        existing.setReplacedByHash(newHash);
        refreshTokenRepository.save(existing);

        RefreshToken replacement = RefreshToken.builder()
                .user(user)
                .tokenHash(newHash)
                .expiresAt(OffsetDateTime.now().plus(refreshExpirationMs, ChronoUnit.MILLIS))
                .revoked(false)
                .build();
        refreshTokenRepository.save(replacement);

        UserDetails userDetails = buildUserDetails(user);
        String newAccessToken = tokenProvider.generateToken(userDetails);
        auditService.log(user.getEmail(), user.getRoleId(), "REFRESH_TOKEN", "User", ipAddress);

        return new AuthResult(
                AuthResponse.builder()
                        .accessToken(newAccessToken)
                        .tokenType("Bearer")
                        .email(user.getEmail())
                        .role(user.getRoleId())
                        .build(),
                newRawToken
        );
    }

    @Transactional
    public void logout(String rawRefreshToken, String actorEmail, String ipAddress) {
        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            String tokenHash = sha256(rawRefreshToken);
            refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
                token.setRevoked(true);
                refreshTokenRepository.save(token);
                auditService.log(token.getUser().getEmail(), token.getUser().getRoleId(),
                        "LOGOUT", "User", ipAddress);
            });
        } else if (actorEmail != null && !actorEmail.isBlank()) {
            userRepository.findByEmail(actorEmail).ifPresent(user -> {
                revokeAllUserTokens(user);
                auditService.log(user.getEmail(), user.getRoleId(), "LOGOUT", "User", ipAddress);
            });
        }
    }

    private String issueRefreshToken(User user) {
        String raw = generateRandomToken();
        RefreshToken entity = RefreshToken.builder()
                .user(user)
                .tokenHash(sha256(raw))
                .expiresAt(OffsetDateTime.now().plus(refreshExpirationMs, ChronoUnit.MILLIS))
                .revoked(false)
                .build();
        refreshTokenRepository.save(entity);
        return raw;
    }

    private void revokeAllUserTokens(User user) {
        var active = refreshTokenRepository.findByUserIdAndRevokedFalse(user.getId());
        for (RefreshToken t : active) {
            t.setRevoked(true);
        }
        refreshTokenRepository.saveAll(active);
    }

    private UserDetails buildUserDetails(User user) {
        return org.springframework.security.core.userdetails.User.builder()
                .username(user.getEmail())
                .password(user.getPasswordHash())
                .roles(user.getRoleId())
                .build();
    }

    private String generateRandomToken() {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }
}
