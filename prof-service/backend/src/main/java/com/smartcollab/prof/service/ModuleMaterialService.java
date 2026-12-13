package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ModuleMaterialDto;
import com.smartcollab.prof.model.MaterialKind;
import com.smartcollab.prof.model.ModuleMaterial;
import com.smartcollab.prof.repository.ModuleMaterialRepository;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class ModuleMaterialService {
    private static final long MAX_PDF_BYTES = 20L * 1024 * 1024;
    private final ModuleMaterialRepository materials;
    public ModuleMaterialService(ModuleMaterialRepository materials) { this.materials = materials; }

    @Transactional(readOnly = true)
    public List<ModuleMaterialDto> list(UUID professorId, String moduleName) {
        return materials.findByProfessorIdAndModuleNameIgnoreCaseOrderByCreatedAtDesc(professorId, moduleName)
                .stream().map(this::dto).toList();
    }

    public ModuleMaterialDto create(UUID professorId, String moduleName, String kind, String title,
            String description, MultipartFile pdf) {
        String module = clean(moduleName, 120, "Le nom du module est obligatoire.");
        String label = clean(title, 200, "Le titre est obligatoire.");
        MaterialKind type;
        try { type = MaterialKind.valueOf(kind == null ? "" : kind.trim().toUpperCase()); }
        catch (IllegalArgumentException ex) { throw bad("Type invalide : COURS, TP ou PROJET."); }
        if (description != null && description.length() > 10000) throw bad("La description dépasse 10 000 caractères.");
        ModuleMaterial material = new ModuleMaterial();
        material.setProfessorId(professorId); material.setModuleName(module); material.setKind(type);
        material.setTitle(label); material.setDescription(description == null ? "" : description.trim());
        if (pdf != null && !pdf.isEmpty()) attachPdf(material, pdf);
        return dto(materials.save(material));
    }

    @Transactional(readOnly = true)
    public ModuleMaterial require(UUID id) {
        return materials.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document introuvable."));
    }
    public void delete(UUID professorId, UUID id) {
        ModuleMaterial found = materials.findByIdAndProfessorId(id, professorId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contenu introuvable."));
        materials.delete(found);
    }
    private void attachPdf(ModuleMaterial m, MultipartFile pdf) {
        if (pdf.getSize() > MAX_PDF_BYTES) throw bad("Le PDF dépasse la limite de 20 Mo.");
        String filename = pdf.getOriginalFilename() == null ? "description.pdf" : pdf.getOriginalFilename();
        if (!filename.toLowerCase().endsWith(".pdf") || (pdf.getContentType() != null && !pdf.getContentType().equalsIgnoreCase("application/pdf")))
            throw bad("Seuls les fichiers PDF sont acceptés.");
        try {
            byte[] bytes = pdf.getBytes();
            if (bytes.length < 5 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-')
                throw bad("Le fichier fourni n'est pas un PDF valide.");
            m.setPdfName(filename.replaceAll("[\\\\/\\r\\n]", "_").substring(0, Math.min(filename.length(), 255)));
            m.setPdfContent(bytes);
        } catch (IOException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Impossible de lire le PDF."); }
    }
    private String clean(String value, int max, String message) {
        String result = value == null ? "" : value.trim();
        if (result.isEmpty() || result.length() > max) throw bad(message);
        return result;
    }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private ModuleMaterialDto dto(ModuleMaterial m) { return new ModuleMaterialDto(m.getId(), m.getProfessorId(), m.getModuleName(), m.getKind(), m.getTitle(), m.getDescription(), m.getPdfName(), m.getCreatedAt()); }
}
