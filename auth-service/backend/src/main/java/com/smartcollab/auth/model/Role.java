package com.smartcollab.auth.model;

public enum Role {
    STUDENT,
    PROFESSOR,
    /** Super administrateur (supervision de tous les campus). */
    ADMIN,
    /** Administrateur d'un seul campus : ne voit et ne gere que les comptes de son campus. */
    CAMPUS_ADMIN
}
