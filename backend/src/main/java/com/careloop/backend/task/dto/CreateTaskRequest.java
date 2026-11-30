package com.careloop.backend.task.dto;

import com.careloop.backend.task.model.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateTaskRequest {
    @NotNull(message = "Patient ID is required")
    private UUID patientId;

    @NotBlank(message = "Task title is required")
    private String title;

    @NotNull(message = "Priority is required")
    private TaskPriority priority;

    private String assignedRole;
}
