package com.smartcollab.chat.model;

import com.smartcollab.chat.crypto.EncryptedTextConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Un message de la discussion d'un groupe de projet (table chat_messages de chat_db).
 * Les identifiants viennent des autres services (aucune clé étrangère entre bases) ; le prénom et le nom de l'auteur
 * sont copiés pour que l'historique reste lisible même si le compte change.
 * Une pièce jointe (PDF / Word) est stockée sur disque : on ne garde ici que ses métadonnées et le nom du fichier stocké.
 */
@Entity
@Table(name = "chat_messages", indexes = {
        @Index(name = "idx_chat_team_created", columnList = "team_id, created_at"),
        @Index(name = "idx_chat_sender", columnList = "sender_id")
})
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36, updatable = false, nullable = false)
    private UUID id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "team_id", nullable = false, length = 36)
    private UUID teamId;

    /** Les messages d'avant l'ajout de cette colonne sont ceux du groupe (valeur par défaut). */
    @Enumerated(EnumType.STRING)
    @Column(name = "channel", nullable = false, columnDefinition = "varchar(10) not null default 'GROUP'")
    private ChatChannel channel = ChatChannel.GROUP;

    @Column(name = "sender_role", length = 20)
    private String senderRole;

    @Column(name = "edited_at")
    private OffsetDateTime editedAt;

    /** Message supprimé par son auteur : la ligne reste (texte et fichier effacés) pour que tout le monde voie la suppression. */
    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "sender_id", nullable = false, length = 36)
    private UUID senderId;

    @Column(name = "sender_first_name", length = 100)
    private String senderFirstName;

    @Column(name = "sender_last_name", length = 100)
    private String senderLastName;

    @Convert(converter = EncryptedTextConverter.class)
    @Column(name = "content", columnDefinition = "TEXT")
    private String content;

    @Column(name = "attachment_name", length = 255)
    private String attachmentName;

    @Column(name = "attachment_type", length = 120)
    private String attachmentType;

    @Column(name = "attachment_size")
    private Long attachmentSize;

    /** Nom du fichier sur le disque (UUID + extension) : jamais le nom choisi par l'utilisateur. */
    @Column(name = "attachment_key", length = 80)
    private String attachmentKey;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    public ChatMessage() {
    }

    public ChatMessage(UUID projectId, UUID teamId, UUID senderId, String senderFirstName, String senderLastName, String content) {
        this.projectId = projectId;
        this.teamId = teamId;
        this.senderId = senderId;
        this.senderFirstName = senderFirstName;
        this.senderLastName = senderLastName;
        this.content = content;
        this.createdAt = OffsetDateTime.now();
    }

    public void attach(String name, String type, long size, String key) {
        this.attachmentName = name;
        this.attachmentType = type;
        this.attachmentSize = size;
        this.attachmentKey = key;
    }

    public void postedIn(ChatChannel channel, String senderRole) {
        this.channel = channel;
        this.senderRole = senderRole;
    }

    public ChatChannel getChannel() { return channel; }
    public String getSenderRole() { return senderRole; }

    public void edit(String content) {
        this.content = content;
        this.editedAt = OffsetDateTime.now();
    }

    public void erase() {
        this.content = null;
        this.attachmentName = null;
        this.attachmentType = null;
        this.attachmentSize = null;
        this.attachmentKey = null;
        this.deletedAt = OffsetDateTime.now();
    }

    public OffsetDateTime getEditedAt() { return editedAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }

    public boolean hasAttachment() {
        return attachmentKey != null;
    }

    public UUID getId() { return id; }
    public UUID getProjectId() { return projectId; }
    public UUID getTeamId() { return teamId; }
    public UUID getSenderId() { return senderId; }
    public String getSenderFirstName() { return senderFirstName; }
    public String getSenderLastName() { return senderLastName; }
    public String getContent() { return content; }
    public String getAttachmentName() { return attachmentName; }
    public String getAttachmentType() { return attachmentType; }
    public Long getAttachmentSize() { return attachmentSize; }
    public String getAttachmentKey() { return attachmentKey; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
