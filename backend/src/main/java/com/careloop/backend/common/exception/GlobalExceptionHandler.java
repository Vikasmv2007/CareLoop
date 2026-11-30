package com.careloop.backend.common.exception;

import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.time.Instant;
import java.util.stream.Collectors;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    private static final MediaType PROBLEM_JSON = MediaType.APPLICATION_PROBLEM_JSON;

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetailResponse> handleValidationException(
            MethodArgumentNotValidException ex, HttpServletRequest request) {
        String errors = ex.getBindingResult().getAllErrors().stream()
                .map(error -> {
                    String fieldName = error instanceof FieldError fe ? fe.getField() : error.getObjectName();
                    return fieldName + ": " + error.getDefaultMessage();
                })
                .collect(Collectors.joining(", "));

        return buildProblem(HttpStatus.BAD_REQUEST, "https://api.careloop.com/errors/validation",
                "Validation Failed", errors, request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ProblemDetailResponse> handleUnreadableMessage(
            HttpMessageNotReadableException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.BAD_REQUEST, "https://api.careloop.com/errors/malformed-request",
                "Malformed Request Body", "Request body is invalid or missing required fields.", request);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ProblemDetailResponse> handleMaxUploadSize(
            MaxUploadSizeExceededException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.PAYLOAD_TOO_LARGE, "https://api.careloop.com/errors/file-too-large",
                "File Too Large", "Uploaded file exceeds the maximum allowed size of 5 MB.", request);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ProblemDetailResponse> handleNotFound(
            ResourceNotFoundException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.NOT_FOUND, "https://api.careloop.com/errors/not-found",
                "Resource Not Found", ex.getMessage(), request);
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<ProblemDetailResponse> handleConflict(
            ConflictException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.CONFLICT, "https://api.careloop.com/errors/conflict",
                "Conflict", ex.getMessage(), request);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ProblemDetailResponse> handleDataIntegrity(
            DataIntegrityViolationException ex, HttpServletRequest request) {
        log.warn("Data integrity violation at {}: {}", request.getRequestURI(), ex.getMostSpecificCause().getMessage());
        return buildProblem(HttpStatus.CONFLICT, "https://api.careloop.com/errors/conflict",
                "Conflict", "The requested operation conflicts with an existing record.", request);
    }

    @ExceptionHandler(ConsentRequiredException.class)
    public ResponseEntity<ProblemDetailResponse> handleConsentRequired(
            ConsentRequiredException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.FORBIDDEN, "https://api.careloop.com/errors/consent-required",
                "Consent Required", ex.getMessage(), request);
    }

    @ExceptionHandler(BusinessRuleException.class)
    public ResponseEntity<ProblemDetailResponse> handleBusinessRule(
            BusinessRuleException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.BAD_REQUEST, "https://api.careloop.com/errors/business-rule",
                "Business Rule Violation", ex.getMessage(), request);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ProblemDetailResponse> handleAuthentication(
            AuthenticationException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.UNAUTHORIZED, "https://api.careloop.com/errors/unauthorized",
                "Unauthorized", "Authentication is required to access this resource.", request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetailResponse> handleAccessDeniedException(
            AccessDeniedException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.FORBIDDEN, "https://api.careloop.com/errors/forbidden",
                "Access Denied", "You do not have permission to access this resource.", request);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ProblemDetailResponse> handleIllegalArgumentException(
            IllegalArgumentException ex, HttpServletRequest request) {
        return buildProblem(HttpStatus.BAD_REQUEST, "https://api.careloop.com/errors/bad-request",
                "Bad Request", ex.getMessage(), request);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetailResponse> handleGlobalException(
            Exception ex, HttpServletRequest request) {
        log.error("Unhandled exception at {}", request.getRequestURI(), ex);
        return buildProblem(HttpStatus.INTERNAL_SERVER_ERROR, "https://api.careloop.com/errors/internal-server-error",
                "Internal Server Error", "An unexpected error occurred. Please try again later.", request);
    }

    private ResponseEntity<ProblemDetailResponse> buildProblem(
            HttpStatus status, String type, String title, String detail, HttpServletRequest request) {
        ProblemDetailResponse problem = ProblemDetailResponse.builder()
                .type(type)
                .title(title)
                .status(status.value())
                .detail(detail)
                .instance(request.getRequestURI())
                .timestamp(Instant.now())
                .build();
        return ResponseEntity.status(status).contentType(PROBLEM_JSON).body(problem);
    }
}
