package com.smartcollab.auth.model;

import com.smartcollab.auth.dto.ProfessorAssignment;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @Column(nullable = false, unique = true, length = 180)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    // VARCHAR (et non enum MySQL natif) pour pouvoir ajouter des roles sans migration de colonne
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private Role role;

    @Column(name = "sexe", length = 20)
    private String sexe;

    @Enumerated(EnumType.STRING)
    @Column(name = "campus", length = 50)
    private Campus campus;

    @Column(name = "matricule", length = 50)
    private String matricule;

    @Column(name = "filiere", length = 100)
    private String filiere;

    @Column(name = "niveau", length = 50)
    private String niveau;

    @Column(name = "groupe", length = 50)
    private String groupe;

    @Column(name = "matiere", length = 500)
    private String matiere;

    @Column(name = "phone", length = 30)
    private String phone;

    // Un professeur enseigne souvent à plusieurs groupes (ex. 5DSIO G1, 5DSIO G2, 5DSIO G3) : table user_groupes
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_groupes", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "groupe", length = 60)
    private Set<String> groupes = new LinkedHashSet<>();

    // Affectations structurées par niveau (niveau -> groupes + matières)
    @Convert(converter = ProfessorAssignmentsConverter.class)
    @Column(name = "enseignements", columnDefinition = "TEXT")
    private List<ProfessorAssignment> enseignements = new ArrayList<>();

    @Column(name = "avatar_url", columnDefinition = "MEDIUMTEXT")
    private String avatarUrl;

    @Column(columnDefinition = "TEXT")
    private String bio;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public User() {
    }

    public User(String email, String passwordHash, String firstName, String lastName, Role role) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.firstName = firstName;
        this.lastName = lastName;
        this.role = role;
    }

    public User(String email, String passwordHash, String firstName, String lastName, Role role, Campus campus) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.firstName = firstName;
        this.lastName = lastName;
        this.role = role;
        this.campus = campus;
    }

    public User(String email, String passwordHash, String firstName, String lastName, Role role, String sexe, Campus campus) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.firstName = firstName;
        this.lastName = lastName;
        this.role = role;
        this.sexe = sexe;
        this.campus = campus;
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = OffsetDateTime.now();
        this.updatedAt = OffsetDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    // Getters and Setters

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public String getSexe() {
        return sexe;
    }

    public void setSexe(String sexe) {
        this.sexe = sexe;
    }

    public Campus getCampus() {
        return campus;
    }

    public void setCampus(Campus campus) {
        this.campus = campus;
    }

    public String getMatricule() {
        return matricule;
    }

    public void setMatricule(String matricule) {
        this.matricule = matricule;
    }

    // Alias for studentIdentifier for backward compatibility
    public String getStudentIdentifier() {
        return matricule;
    }

    public void setStudentIdentifier(String studentIdentifier) {
        this.matricule = studentIdentifier;
    }

    public String getFiliere() {
        return filiere;
    }

    public void setFiliere(String filiere) {
        this.filiere = filiere;
    }

    public String getNiveau() {
        return niveau;
    }

    public void setNiveau(String niveau) {
        this.niveau = niveau;
    }

    public String getGroupe() {
        return groupe;
    }

    public void setGroupe(String groupe) {
        this.groupe = groupe;
    }

    public String getMatiere() {
        return matiere;
    }

    public void setMatiere(String matiere) {
        this.matiere = matiere;
    }

    public Set<String> getGroupes() {
        return groupes;
    }

    public void setGroupes(Set<String> groupes) {
        this.groupes = groupes == null ? new LinkedHashSet<>() : groupes;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public void setAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public List<ProfessorAssignment> getEnseignements() {
        return enseignements;
    }

    public void setEnseignements(List<ProfessorAssignment> enseignements) {
        this.enseignements = enseignements == null ? new ArrayList<>() : new ArrayList<>(enseignements);
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }
}
