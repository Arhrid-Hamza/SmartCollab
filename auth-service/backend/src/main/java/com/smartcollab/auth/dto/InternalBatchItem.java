package com.smartcollab.auth.dto;

import java.util.UUID;

/** Un élément d'une modification groupée (PUT /api/v1/internal/users/batch). */
public record InternalBatchItem(UUID id, InternalUserRequest user) {}
