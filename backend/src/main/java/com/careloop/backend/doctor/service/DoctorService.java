package com.careloop.backend.doctor.service;

import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.doctor.dto.DoctorDto;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DoctorService {

    private final DoctorRepository doctorRepository;

    public List<DoctorDto> listDoctors() {
        return doctorRepository.findAll().stream()
                .map(this::mapToDto)
                .toList();
    }

    public DoctorDto getDoctor(UUID id) {
        Doctor doctor = doctorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor not found"));
        return mapToDto(doctor);
    }

    public DoctorDto mapToDto(Doctor doctor) {
        return DoctorDto.builder()
                .id(doctor.getId())
                .name(doctor.getName())
                .department(doctor.getDepartment())
                .system(doctor.getSystem())
                .initials(doctor.getInitials())
                .build();
    }
}
