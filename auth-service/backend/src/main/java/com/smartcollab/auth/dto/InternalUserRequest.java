package com.smartcollab.auth.dto;

import com.smartcollab.auth.model.Campus;
import com.smartcollab.auth.model.Role;

import java.util.List;

/**
 * Corps envoyé par admin-service pour créer / remplacer un compte.
 * password : en clair, haché ici (BCrypt) ; vide à la modification = mot de passe inchangé.
 */
public record InternalUserRequest(
        String email,
        String password,
        String firstName,
        String lastName,
        Role role,
        String sexe,
        Campus campus,
        String matricule,
        String filiere,
        String niveau,
        String groupe,
        String matiere,
        List<String> groupes,
        String avatarUrl,
        String bio,
        String phone,
        List<ProfessorAssignment> enseignements
) {}
