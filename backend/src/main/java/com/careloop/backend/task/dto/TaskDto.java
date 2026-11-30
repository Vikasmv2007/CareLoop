package com.careloop.backend.task.dto;

import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.model.TaskStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TaskDto {
    private UUID id;
    private UUID patientId;
    private String patientName;
    private String title;
    private TaskStatus status;
    private TaskPriority priority;
    private String assignedRole;
    private String sourceType;
    private UUID sourceId;
    private OffsetDateTime createdAt;
}
