package com.smartcollab.auth.service;

import com.smartcollab.auth.dto.ProfessorAssignment;
import com.smartcollab.auth.dto.StudentProfessorDto;
import com.smartcollab.auth.model.Campus;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Professeurs d'un étudiant : même campus (ou professeur "ALL"), et une affectation (enseignements) dont le niveau
 * est celui de l'étudiant et dont les groupes contiennent son groupe. Un professeur peut donner plusieurs modules.
 */
@Service
@Transactional(readOnly = true)
public class StudentProfessorService {

    private static final String UNKNOWN_MODULE = "Module non précisé";

    private final UserRepository userRepository;

    public StudentProfessorService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public List<StudentProfessorDto> forStudent(User student) {
        List<StudentProfessorDto> result = new ArrayList<>();
        for (User prof : userRepository.findByRole(Role.PROFESSOR)) {
            if (!campusMatches(prof.getCampus(), student.getCampus())) {
                continue;
            }
            Set<String> modules = modulesFor(prof, student);
            if (!modules.isEmpty()) {
                result.add(new StudentProfessorDto(prof.getId(), prof.getFirstName(), prof.getLastName(),
                        prof.getAvatarUrl(), new ArrayList<>(modules)));
            }
        }
        result.sort(Comparator.comparing((StudentProfessorDto p) -> nullToEmpty(p.lastName()).toLowerCase())
                .thenComparing(p -> nullToEmpty(p.firstName()).toLowerCase()));
        return result;
    }

    /** Tous les étudiants enseignés par ce professeur (même campus + même niveau/groupe selon enseignements). */
    public List<User> studentsForProfessor(User prof) {
        if (prof == null) return List.of();
        boolean hasAssignments = prof.getEnseignements() != null && !prof.getEnseignements().isEmpty();
        boolean hasLegacyGroups = prof.getGroupes() != null && !prof.getGroupes().isEmpty();
        List<User> result = new ArrayList<>();
        for (User student : userRepository.findByRole(Role.STUDENT)) {
            if (!campusMatches(prof.getCampus(), student.getCampus())) {
                continue;
            }
            if (!hasAssignments && !hasLegacyGroups) {
                result.add(student);
                continue;
            }
            if (hasAssignments) {
                boolean matched = prof.getEnseignements().stream().anyMatch(a ->
                        same(a.niveau(), student.getNiveau())
                                && (a.groupes() == null || a.groupes().isEmpty()
                                || a.groupes().stream().anyMatch(g -> same(g, student.getGroupe()))));
                if (matched) result.add(student);
            } else if (prof.getGroupes().stream().anyMatch(g -> same(g, student.getGroupe()))) {
                result.add(student);
            }
        }
        result.sort(Comparator.comparing((User u) -> nullToEmpty(u.getLastName()).toLowerCase())
                .thenComparing(u -> nullToEmpty(u.getFirstName()).toLowerCase()));
        return result;
    }

    private Set<String> modulesFor(User prof, User student) {
        Set<String> modules = new LinkedHashSet<>();
        List<ProfessorAssignment> assignments = prof.getEnseignements();

        if (assignments != null && !assignments.isEmpty()) {
            for (ProfessorAssignment a : assignments) {
                if (!same(a.niveau(), student.getNiveau())) {
                    continue;
                }
                List<String> groupes = a.groupes() == null ? List.of() : a.groupes();
                if (!groupes.isEmpty() && groupes.stream().noneMatch(g -> same(g, student.getGroupe()))) {
                    continue;
                }
                if (a.matieres() == null || a.matieres().isEmpty()) {
                    modules.add(UNKNOWN_MODULE);
                } else {
                    a.matieres().stream().filter(m -> m != null && !m.isBlank()).map(String::trim).forEach(modules::add);
                }
            }
            return modules;
        }

        // Anciens comptes sans "enseignements" : champs historiques (groupes + matière)
        boolean groupMatches = prof.getGroupes().stream().anyMatch(g -> same(g, student.getGroupe()));
        if (groupMatches && prof.getMatiere() != null && !prof.getMatiere().isBlank()) {
            for (String m : prof.getMatiere().split(",")) {
                if (!m.isBlank()) {
                    modules.add(m.trim());
                }
            }
        }
        return modules;
    }

    private boolean campusMatches(Campus profCampus, Campus studentCampus) {
        if (profCampus == Campus.ALL) {
            return true;
        }
        return profCampus != null && profCampus == studentCampus;
    }

    private boolean same(String a, String b) {
        return a != null && b != null && normalize(a).equalsIgnoreCase(normalize(b));
    }

    private String normalize(String s) {
        return s.trim().replaceAll("\\s+", " ");
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }
}
