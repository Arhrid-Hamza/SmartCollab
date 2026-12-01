package com.smartcollab.admin.model;

import com.smartcollab.admin.dto.ProfessorAssignment;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Vue d'un compte côté admin-service : simple objet (PAS une entité JPA).
 * Les comptes vivent dans auth_db ; admin-service les lit / modifie uniquement via l'API interne de auth-service.
 * password : mot de passe EN CLAIR à transmettre à auth-service (qui le hache) ; toujours null quand le compte est lu.
 */
public class User {

    private UUID id;
    private String email;
    private String password;
    private String firstName;
    private String lastName;
    private Role role;
    private String sexe;
    private Campus campus;
    private String matricule;
    private String filiere;
    private String niveau;
    private String groupe;
    private String matiere;
    private Set<String> groupes = new LinkedHashSet<>();
    private List<ProfessorAssignment> enseignements = new ArrayList<>();
    private String avatarUrl;
    private String bio;
    private String phone;
    private OffsetDateTime createdAt;

    public User() {
    }

    public User(String email, String password, String firstName, String lastName, Role role, Campus campus) {
        this.email = email;
        this.password = password;
        this.firstName = firstName;
        this.lastName = lastName;
        this.role = role;
        this.campus = campus;
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }

    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }

    public String getSexe() { return sexe; }
    public void setSexe(String sexe) { this.sexe = sexe; }

    public Campus getCampus() { return campus; }
    public void setCampus(Campus campus) { this.campus = campus; }

    public String getMatricule() { return matricule; }
    public void setMatricule(String matricule) { this.matricule = matricule; }

    public String getFiliere() { return filiere; }
    public void setFiliere(String filiere) { this.filiere = filiere; }

    public String getNiveau() { return niveau; }
    public void setNiveau(String niveau) { this.niveau = niveau; }

    public String getGroupe() { return groupe; }
    public void setGroupe(String groupe) { this.groupe = groupe; }

    public String getMatiere() { return matiere; }
    public void setMatiere(String matiere) { this.matiere = matiere; }

    public Set<String> getGroupes() { return groupes; }
    public void setGroupes(Set<String> groupes) { this.groupes = groupes == null ? new LinkedHashSet<>() : groupes; }

    public List<ProfessorAssignment> getEnseignements() { return enseignements; }
    public void setEnseignements(List<ProfessorAssignment> enseignements) { this.enseignements = enseignements == null ? new ArrayList<>() : new ArrayList<>(enseignements); }

    public String getAvatarUrl() { return avatarUrl; }
    public void setAvatarUrl(String avatarUrl) { this.avatarUrl = avatarUrl; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
