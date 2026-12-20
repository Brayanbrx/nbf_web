package bo.saludplena.orders;

import org.springframework.data.jpa.repository.JpaRepository;

interface OrderSettingsRepository extends JpaRepository<OrderSettings, Short> {
}
