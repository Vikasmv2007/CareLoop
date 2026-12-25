package com.careloop.backend.common.audit;

import com.careloop.backend.audit.model.AuditLog;
import com.careloop.backend.audit.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(String actor, String role, String action, String entity, String ipAddress) {
        AuditLog auditLog = AuditLog.builder()
                .actor(actor)
                .role(role)
                .action(action)
                .entity(entity)
                .ipAddress(ipAddress)
                .build();
        auditLogRepository.save(auditLog);
    }
}
