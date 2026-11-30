package com.careloop.backend.notification.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.notification.dto.NotificationDto;
import com.careloop.backend.notification.model.Notification;
import com.careloop.backend.notification.repository.NotificationRepository;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final ConsentRepository consentRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional
    public boolean sendReminderIfConsented(Patient patient, String title, String body, String actor, String role, String ipAddress) {
        boolean remindersAllowed = consentRepository.findByPatient(patient)
                .map(Consent::isReminders)
                .orElse(true);
        if (!remindersAllowed) {
            return false;
        }
        Notification notification = Notification.builder()
                .user(patient.getUser())
                .title(title)
                .body(body)
                .read(false)
                .build();
        notificationRepository.save(notification);
        auditService.log(actor, role, "NOTIFY_REMINDER", "Notification:" + notification.getId(), ipAddress);
        return true;
    }

    @Transactional
    public void sendDirectNotice(User user, String title, String body) {
        Notification notification = Notification.builder()
                .user(user)
                .title(title)
                .body(body)
                .read(false)
                .build();
        notificationRepository.save(notification);
    }

    public List<NotificationDto> getMyNotifications(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional
    public NotificationDto markAsRead(String email, UUID notificationId, String ipAddress) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (!notification.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("You cannot modify another user's notification.");
        }
        notification.setRead(true);
        notificationRepository.save(notification);
        auditService.log(email, user.getRoleId(), "READ_NOTIFICATION", "Notification:" + notificationId, ipAddress);
        return mapToDto(notification);
    }

    private NotificationDto mapToDto(Notification n) {
        return NotificationDto.builder()
                .id(n.getId())
                .title(n.getTitle())
                .body(n.getBody())
                .read(n.isRead())
                .createdAt(n.getCreatedAt())
                .build();
    }
}
