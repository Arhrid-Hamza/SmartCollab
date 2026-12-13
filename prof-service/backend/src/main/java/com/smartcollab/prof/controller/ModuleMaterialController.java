package com.smartcollab.prof.controller;

import com.smartcollab.prof.dto.ModuleMaterialDto;
import com.smartcollab.prof.model.ModuleMaterial;
import com.smartcollab.prof.security.AuthenticatedUser;
import com.smartcollab.prof.service.ModuleMaterialService;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/modules")
public class ModuleMaterialController {
    private final ModuleMaterialService service;
    public ModuleMaterialController(ModuleMaterialService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ModuleMaterialDto> list(@RequestParam UUID professorId, @RequestParam String moduleName) {
        return service.list(professorId, moduleName);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<ModuleMaterialDto> create(@AuthenticationPrincipal AuthenticatedUser me,
            @RequestParam String moduleName, @RequestParam String kind, @RequestParam String title,
            @RequestParam(required = false) String description, @RequestPart(required = false) MultipartFile pdf) {
        return ResponseEntity.status(201).body(service.create(me.userId(), moduleName, kind, title, description, pdf));
    }

    @GetMapping("/materials/{id}/pdf")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ResponseEntity<ByteArrayResource> pdf(@PathVariable UUID id) {
        ModuleMaterial m = service.require(id);
        if (m.getPdfContent() == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(m.getPdfName()).build().toString())
                .body(new ByteArrayResource(m.getPdfContent()));
    }

    @DeleteMapping("/materials/{id}")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        service.delete(me.userId(), id); return ResponseEntity.noContent().build();
    }
}
