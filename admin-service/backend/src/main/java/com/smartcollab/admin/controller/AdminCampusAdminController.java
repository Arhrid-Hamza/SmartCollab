package com.smartcollab.admin.controller;

import com.smartcollab.admin.dto.CampusAdminCreatedResponse;
import com.smartcollab.admin.dto.UserDto;
import com.smartcollab.admin.service.AuditService;
import com.smartcollab.admin.service.CampusAdminProvisioningService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * /api/v1/admin/campus-admins : liste + recherche (GET), création (POST), modification (PUT /{id}) et suppression (DELETE /{id})
 * des administrateurs de campus. Réservé au SUPER administrateur (rôle ADMIN) : un CAMPUS_ADMIN ne peut jamais créer d'admin.
 */
@RestController
@RequestMapping("/api/v1/admin/campus-admins")
@PreAuthorize("hasRole('ADMIN')")
public class AdminCampusAdminController {

    private final CampusAdminProvisioningService provisioningService;
    private final AuditService audit;

    public AdminCampusAdminController(CampusAdminProvisioningService provisioningService, AuditService audit) {
        this.provisioningService = provisioningService;
        this.audit = audit;
    }

    /** Recherche : ?campus=CFC (ou ALL / vide = tous) et ?q=texte (nom, prénom, email, téléphone, campus). */
    @GetMapping
    public List<UserDto> search(
            @RequestParam(value = "campus", required = false) String campus,
            @RequestParam(value = "q", required = false) String q
    ) {
        return provisioningService.search(campus, q);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CampusAdminCreatedResponse> create(
            @RequestParam(value = "lastName", required = false) String lastName,
            @RequestParam(value = "firstName", required = false) String firstName,
            @RequestParam(value = "sexe", required = false) String sexe,
            @RequestParam(value = "campus", required = false) String campus,
            @RequestParam(value = "phone", required = false) String phone,
            @RequestParam(value = "photo", required = false) MultipartFile photo
    ) {
        CampusAdminCreatedResponse created = provisioningService.createCampusAdmin(lastName, firstName, sexe, campus, phone, photo);
        audit.record("CREATE_CAMPUS_ADMIN", created.user().id(), created.email(), created.user().campus() == null ? null : created.user().campus().name());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** Modification du profil (multipart) : nom, prénom, campus, téléphone ; mot de passe et photo optionnels. */
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UserDto> update(
            @PathVariable UUID id,
            @RequestParam(value = "lastName", required = false) String lastName,
            @RequestParam(value = "firstName", required = false) String firstName,
            @RequestParam(value = "campus", required = false) String campus,
            @RequestParam(value = "phone", required = false) String phone,
            @RequestParam(value = "password", required = false) String password,
            @RequestParam(value = "photo", required = false) MultipartFile photo
    ) {
        UserDto updated = provisioningService.updateCampusAdmin(id, lastName, firstName, campus, phone, password, photo);
        audit.record("UPDATE_CAMPUS_ADMIN", id, updated.email(), null);
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        provisioningService.deleteCampusAdmin(id);
        audit.record("DELETE_CAMPUS_ADMIN", id, null, null);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException ex) {
        String message = ex.getReason() != null ? ex.getReason() : "Erreur lors de l'opération sur l'administrateur de campus.";
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", message));
    }
}
