package com.careloop.backend.auth.service;

import com.careloop.backend.auth.dto.AuthResponse;
import com.careloop.backend.auth.dto.LoginRequest;
import com.careloop.backend.auth.dto.RegisterRequest;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.security.JwtTokenProvider;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final AuthenticationManager authenticationManager;
    private final AuditService auditService;

    @Transactional
    public AuthResponse register(RegisterRequest request, String ipAddress) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email is already registered.");
        }

        User user = User.builder()
                .email(request.getEmail())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .roleId(request.getRole().toUpperCase())
                .failedLoginAttempts(0)
                .accountLocked(false)
                .build();
        userRepository.save(user);

        // If PATIENT role, create default patient profile
        if ("PATIENT".equalsIgnoreCase(request.getRole())) {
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
        }

        auditService.log(request.getEmail(), request.getRole(), "REGISTER", "User", ipAddress);

        UserDetails userDetails = org.springframework.security.core.userdetails.User.builder()
                .username(user.getEmail())
                .password(user.getPasswordHash())
                .roles(user.getRoleId())
                .build();

        String token = tokenProvider.generateToken(userDetails);

        return AuthResponse.builder()
                .accessToken(token)
                .tokenType("Bearer")
                .email(user.getEmail())
                .role(user.getRoleId())
                .build();
    }

    @Transactional
    public AuthResponse login(LoginRequest request, String ipAddress) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));

        if (user.isAccountLocked()) {
            throw new IllegalArgumentException("Account is locked due to multiple failed login attempts.");
        }

        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
            );
            // Reset failed attempts on success
            user.setFailedLoginAttempts(0);
            user.setLockTime(null);
            userRepository.save(user);

            UserDetails userDetails = (UserDetails) authentication.getPrincipal();
            String token = tokenProvider.generateToken(userDetails);

            auditService.log(user.getEmail(), user.getRoleId(), "LOGIN", "User", ipAddress);

            return AuthResponse.builder()
                    .accessToken(token)
                    .tokenType("Bearer")
                    .email(user.getEmail())
                    .role(user.getRoleId())
                    .build();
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
}
