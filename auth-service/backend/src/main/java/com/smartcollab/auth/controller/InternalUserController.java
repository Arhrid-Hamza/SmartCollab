package com.smartcollab.auth.controller;

import com.smartcollab.auth.dto.InternalBatchItem;
import com.smartcollab.auth.dto.InternalUserRequest;
import com.smartcollab.auth.dto.UserDto;
import com.smartcollab.auth.service.UserAccountService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * API réservée à admin-service (JWT ADMIN ou CAMPUS_ADMIN transmis tel quel).
 * Un CAMPUS_ADMIN est limité à son campus (étudiants / professeurs) : voir UserAccountService.
 */
@RestController
@RequestMapping("/api/v1/internal/users")
@PreAuthorize("hasAnyRole('ADMIN', 'CAMPUS_ADMIN')")
public class InternalUserController {

    private final UserAccountService accounts;

    public InternalUserController(UserAccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public List<UserDto> list() {
        return accounts.list();
    }

    @GetMapping("/{id}")
    public UserDto get(@PathVariable UUID id) {
        return accounts.get(id);
    }

    @PostMapping("/by-ids")
    public List<UserDto> byIds(@RequestBody List<UUID> ids) {
        return accounts.getByIds(ids);
    }

    @GetMapping("/exists/email")
    public boolean emailExists(@RequestParam("value") String value) {
        return accounts.emailExists(value);
    }

    @GetMapping("/exists/matricule")
    public boolean matriculeExists(@RequestParam("value") String value) {
        return accounts.matriculeExists(value);
    }

    @PostMapping
    public ResponseEntity<UserDto> create(@RequestBody InternalUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(accounts.create(request));
    }

    @PutMapping("/batch")
    public List<UserDto> updateBatch(@RequestBody List<InternalBatchItem> items) {
        return accounts.updateBatch(items);
    }

    @PutMapping("/{id}")
    public UserDto update(@PathVariable UUID id, @RequestBody InternalUserRequest request) {
        return accounts.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        accounts.delete(id);
        return ResponseEntity.noContent().build();
    }
}
