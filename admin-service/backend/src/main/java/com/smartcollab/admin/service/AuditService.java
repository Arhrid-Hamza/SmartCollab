package com.smartcollab.admin.service;

import com.smartcollab.admin.model.AdminAuditLog;
import com.smartcollab.admin.repository.AdminAuditLogRepository;
import com.smartcollab.admin.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AdminAuditLogRepository repository;

    public AuditService(AdminAuditLogRepository repository) {
        this.repository = repository;
    }

    /** Ne casse jamais l'opération métier : une erreur d'audit est seulement journalisée. */
    public void record(String action, UUID targetId, String targetEmail, String details) {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            String admin = auth != null && auth.getPrincipal() instanceof AuthenticatedUser u ? u.email() : "inconnu";
            repository.save(new AdminAuditLog(admin, action, targetId, targetEmail, details));
        } catch (RuntimeException ex) {
            log.warn("Écriture du journal d'audit impossible ({})", action, ex);
        }
    }
}
