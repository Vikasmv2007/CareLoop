package com.careloop.backend.task.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.task.dto.CreateTaskRequest;
import com.careloop.backend.task.dto.TaskDto;
import com.careloop.backend.task.model.Task;
import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.model.TaskStatus;
import com.careloop.backend.task.repository.TaskRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TaskService {

    private final TaskRepository taskRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional
    public TaskDto createSystemTask(
            Patient patient,
            String title,
            TaskPriority priority,
            String assignedRole,
            String sourceType,
            UUID sourceId,
            String actor,
            String actorRole,
            String ipAddress) {
        Task task = Task.builder()
                .patient(patient)
                .title(title)
                .status(TaskStatus.OPEN)
                .priority(priority)
                .assignedRole(assignedRole)
                .sourceType(sourceType)
                .sourceId(sourceId)
                .build();
        taskRepository.save(task);
        auditService.log(actor, actorRole, "CREATE_TASK", "Task:" + task.getId(), ipAddress);
        return mapToDto(task);
    }

    @Transactional
    public TaskDto createManualTask(String email, CreateTaskRequest request, String ipAddress) {
        User actor = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Patient patient = patientRepository.findById(request.getPatientId())
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));
        return createSystemTask(
                patient,
                request.getTitle(),
                request.getPriority(),
                request.getAssignedRole() != null ? request.getAssignedRole() : "ADMIN",
                "MANUAL",
                null,
                email,
                actor.getRoleId(),
                ipAddress
        );
    }

    public List<TaskDto> listTasks(TaskStatus status) {
        List<Task> tasks = status == null
                ? taskRepository.findAllByOrderByCreatedAtDesc()
                : taskRepository.findByStatusOrderByCreatedAtDesc(status);
        return tasks.stream().map(this::mapToDto).toList();
    }

    @Transactional
    public TaskDto completeTask(String email, UUID taskId, String ipAddress) {
        User actor = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        task.setStatus(TaskStatus.DONE);
        taskRepository.save(task);
        auditService.log(email, actor.getRoleId(), "COMPLETE_TASK", "Task:" + taskId, ipAddress);
        return mapToDto(task);
    }

    private TaskDto mapToDto(Task task) {
        return TaskDto.builder()
                .id(task.getId())
                .patientId(task.getPatient().getId())
                .patientName(task.getPatient().getName())
                .title(task.getTitle())
                .status(task.getStatus())
                .priority(task.getPriority())
                .assignedRole(task.getAssignedRole())
                .sourceType(task.getSourceType())
                .sourceId(task.getSourceId())
                .createdAt(task.getCreatedAt())
                .build();
    }
}
