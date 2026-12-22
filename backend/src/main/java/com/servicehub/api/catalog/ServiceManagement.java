package com.servicehub.api.catalog;

import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import com.servicehub.api.provider.ProviderProfiles;
import java.time.Clock;
import java.util.Currency;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class ServiceManagement {
    private final ServiceOfferingRepository services;
    private final Categories categories;
    private final ProviderProfiles profiles;
    private final Clock clock;

    ServiceManagement(ServiceOfferingRepository services, Categories categories, ProviderProfiles profiles, Clock clock) {
        this.services = services;
        this.categories = categories;
        this.profiles = profiles;
        this.clock = clock;
    }

    PageResponse<CatalogDtos.OwnedService> own(UUID userId, int page, int size, String sort, String direction) {
        return PageResponse.from(services.findByProviderId(providerId(userId),
                CatalogPagination.services(page, size, sort, direction)).map(ServiceOffering::view));
    }

    CatalogDtos.OwnedService own(UUID userId, UUID id) {
        return services.findByIdAndProviderId(id, providerId(userId)).orElseThrow(ServiceManagement::missing).view();
    }

    @Transactional
    public CatalogDtos.OwnedService create(UUID userId, CatalogDtos.ServiceRequest request) {
        ServiceOffering service = new ServiceOffering();
        service.id = UUID.randomUUID();
        service.providerId = providerId(userId);
        service.status = CatalogDtos.ServiceStatus.INACTIVE;
        service.createdAt = clock.instant();
        return save(service, request);
    }

    @Transactional
    public CatalogDtos.OwnedService update(UUID userId, UUID id, CatalogDtos.ServiceRequest request) {
        ServiceOffering service = lock(userId, id);
        requireMutable(service);
        return save(service, request);
    }

    @Transactional
    public CatalogDtos.OwnedService status(UUID userId, UUID id, CatalogDtos.AvailabilityStatus status) {
        ServiceOffering service = lock(userId, id);
        requireMutable(service);
        if (status == CatalogDtos.AvailabilityStatus.ACTIVE) {
            categories.requireActive(service.categoryId);
        }
        service.status = CatalogDtos.ServiceStatus.valueOf(status.name());
        service.updatedAt = clock.instant();
        return services.saveAndFlush(service).view();
    }

    @Transactional
    public void archive(UUID userId, UUID id) {
        ServiceOffering service = lock(userId, id);
        if (service.status != CatalogDtos.ServiceStatus.ARCHIVED) {
            service.status = CatalogDtos.ServiceStatus.ARCHIVED;
            service.updatedAt = clock.instant();
            services.saveAndFlush(service);
        }
    }

    private CatalogDtos.OwnedService save(ServiceOffering service, CatalogDtos.ServiceRequest request) {
        categories.requireActive(request.categoryId());
        String location = request.serviceLocation() == null || request.serviceLocation().isBlank()
                ? null : request.serviceLocation().strip();
        if (request.deliveryMode() != CatalogDtos.DeliveryMode.ONLINE && location == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "LOCATION_REQUIRED", "Service location required",
                    "Provide a location for in-person services.");
        }
        String currency = request.currency() == null ? "LKR" : request.currency();
        try {
            Currency.getInstance(currency);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CURRENCY", "Invalid currency",
                    "Use a valid ISO 4217 currency code.");
        }
        service.categoryId = request.categoryId();
        service.name = request.name().strip();
        service.description = request.description().strip();
        service.price = request.price();
        service.currency = currency;
        service.durationMinutes = request.durationMinutes();
        service.deliveryMode = request.deliveryMode();
        service.serviceLocation = location;
        service.updatedAt = clock.instant();
        return services.saveAndFlush(service).view();
    }

    private UUID providerId(UUID userId) {
        return profiles.own(userId).id();
    }

    private ServiceOffering lock(UUID userId, UUID id) {
        return services.lockOwned(id, providerId(userId)).orElseThrow(ServiceManagement::missing);
    }

    private static void requireMutable(ServiceOffering service) {
        if (service.status == CatalogDtos.ServiceStatus.ARCHIVED) {
            throw new ApiException(HttpStatus.CONFLICT, "SERVICE_ARCHIVED", "Service archived",
                    "Archived services cannot be modified or reactivated.");
        }
    }

    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found",
                "The service was not found.");
    }
}
