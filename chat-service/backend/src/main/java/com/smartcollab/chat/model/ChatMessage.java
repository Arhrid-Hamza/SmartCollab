package com.smartcollab.chat.model;

import com.smartcollab.chat.crypto.EncryptedTextConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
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
 * Un message de discussion (table chat_messages de chat_db).
 * channel :
 *  - TEAM      : discussion privée entre les étudiants membres de l'équipe.
 *  - PROF_TEAM : discussion dédiée entre le professeur propriétaire du projet et les membres de cette équipe uniquement.
 * messageType : MESSAGE, COURSE_NOTE, TP_NOTE, ANNOUNCEMENT.
 */
@Entity
@Table(name = "chat_messages", indexes = {
        @Index(name = "idx_chat_team_created", columnList = "team_id, created_at"),
        @Index(name = "idx_chat_team_channel_created", columnList = "team_id, channel, created_at"),
        @Index(name = "idx_chat_project_channel_created", columnList = "project_id, channel, created_at"),
        @Index(name = "idx_chat_sender", columnList = "sender_id")
})
public class ChatMessage {

    public static final String CHANNEL_TEAM = "TEAM";
    public static final String CHANNEL_PROF_TEAM = "PROF_TEAM";
    public static final String CHANNEL_DIRECT = "DIRECT";

    public static final String TYPE_MESSAGE = "MESSAGE";
    public static final String TYPE_COURSE_NOTE = "COURSE_NOTE";
    public static final String TYPE_TP_NOTE = "TP_NOTE";
    public static final String TYPE_ANNOUNCEMENT = "ANNOUNCEMENT";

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

    @Column(name = "channel", nullable = false, length = 20, columnDefinition = "varchar(20) not null default 'TEAM'")
    private String channel = CHANNEL_TEAM;

    @Column(name = "message_type", nullable = false, length = 24, columnDefinition = "varchar(24) not null default 'MESSAGE'")
    private String messageType = TYPE_MESSAGE;

    @Column(name = "title", length = 160)
    private String title;

    @Column(name = "is_broadcast", nullable = false, columnDefinition = "boolean not null default false")
    private boolean broadcast;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "sender_id", nullable = false, length = 36)
    private UUID senderId;

    @Column(name = "sender_role", nullable = false, length = 20, columnDefinition = "varchar(20) not null default 'STUDENT'")
    private String senderRole = "STUDENT";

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

    @Column(name = "edited_at")
    private OffsetDateTime editedAt;

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    public ChatMessage() {
    }

    public ChatMessage(UUID projectId, UUID teamId, String channel, String messageType, String title,
                       UUID senderId, String senderRole, String senderFirstName, String senderLastName, String content) {
        this.projectId = projectId;
        this.teamId = teamId;
        this.channel = channel == null || channel.isBlank() ? CHANNEL_TEAM : channel;
        this.messageType = messageType == null || messageType.isBlank() ? TYPE_MESSAGE : messageType;
        this.title = title;
        this.senderId = senderId;
        this.senderRole = senderRole == null || senderRole.isBlank() ? "STUDENT" : senderRole;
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

    public boolean isBroadcast() { return broadcast; }
    public void setBroadcast(boolean broadcast) { this.broadcast = broadcast; }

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

    public boolean hasAttachment() {
        return attachmentKey != null;
    }

    public UUID getId() { return id; }
    public UUID getProjectId() { return projectId; }
    public UUID getTeamId() { return teamId; }
    public String getChannel() { return channel == null || channel.isBlank() ? CHANNEL_TEAM : channel; }
    public String getMessageType() { return messageType == null || messageType.isBlank() ? TYPE_MESSAGE : messageType; }
    public String getTitle() { return title; }
    public UUID getSenderId() { return senderId; }
    public String getSenderRole() { return senderRole == null || senderRole.isBlank() ? "STUDENT" : senderRole; }
    public String getSenderFirstName() { return senderFirstName; }
    public String getSenderLastName() { return senderLastName; }
    public String getContent() { return content; }
    public String getAttachmentName() { return attachmentName; }
    public String getAttachmentType() { return attachmentType; }
    public Long getAttachmentSize() { return attachmentSize; }
    public String getAttachmentKey() { return attachmentKey; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getEditedAt() { return editedAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }
}
