package com.smartcollab.admin.model;

public enum Role {
    STUDENT,
    PROFESSOR,
    /** Super administrateur (tous les campus). */
    ADMIN,
    /** Administrateur d'un seul campus. */
    CAMPUS_ADMIN
}
