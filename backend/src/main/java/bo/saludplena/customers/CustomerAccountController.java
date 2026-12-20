package bo.saludplena.customers;

import static bo.saludplena.customers.CustomerAccountService.blankToNull;

import bo.saludplena.customers.CustomerAccountService.AddressView;
import bo.saludplena.customers.CustomerAccountService.Profile;
import bo.saludplena.security.NewPassword;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.SessionManager;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Solo identidades CUSTOMER activas (SecurityConfig). Los recursos ajenos responden 404. */
@RestController
@RequestMapping("/api/v1/customer")
@Tag(name = "Mi cuenta")
class CustomerAccountController {

    private static final String PHONE = "^$|^\\+?[0-9][0-9 -]{5,18}$";
    private static final String PHONE_MESSAGE = "Escribe un teléfono válido, solo números.";

    record ProfileRequest(
            @NotBlank @Size(max = 120) String name,
            @Pattern(regexp = PHONE, message = PHONE_MESSAGE) String phone) {
    }

    record ChangePasswordRequest(@NotBlank @Size(max = 128) String currentPassword, @NewPassword String newPassword) {
    }

    record AddressRequest(
            @NotBlank @Size(max = 40) String label,
            @NotBlank @Size(max = 120) String recipient,
            @NotBlank @Size(max = 80) String city,
            @NotBlank @Size(max = 250) String addressLine,
            @Size(max = 250) String reference,
            @Pattern(regexp = PHONE, message = PHONE_MESSAGE) String phone,
            boolean isDefault) {

        CustomerAddress.Data toData() {
            return new CustomerAddress.Data(label.strip(), recipient.strip(), city.strip(), addressLine.strip(),
                    blankToNull(reference), blankToNull(phone));
        }
    }

    private final CustomerAccountService account;
    private final SessionManager sessions;

    CustomerAccountController(CustomerAccountService account, SessionManager sessions) {
        this.account = account;
        this.sessions = sessions;
    }

    @GetMapping("/me")
    @Operation(summary = "Perfil propio")
    Profile me() {
        return account.profile();
    }

    @PatchMapping("/me")
    @Operation(summary = "Editar nombre y teléfono; el correo no es editable en V1")
    Profile update(@Valid @RequestBody ProfileRequest body) {
        return account.updateProfile(body.name(), body.phone());
    }

    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cambiar la contraseña y cerrar las demás sesiones")
    void changePassword(@Valid @RequestBody ChangePasswordRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        CustomerAuthService.AuthenticatedCustomer customer =
                account.changePassword(body.currentPassword(), body.newPassword());
        sessions.open(request, response, PrincipalType.CUSTOMER, customer.id(), customer.authVersion());
    }

    @GetMapping("/addresses")
    @Operation(summary = "Direcciones propias")
    List<AddressView> addresses() {
        return account.addresses();
    }

    @PostMapping("/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Guardar una dirección")
    AddressView add(@Valid @RequestBody AddressRequest body) {
        return account.addAddress(body.toData(), body.isDefault());
    }

    @PutMapping("/addresses/{id}")
    @Operation(summary = "Editar una dirección propia")
    AddressView update(@PathVariable UUID id, @Valid @RequestBody AddressRequest body) {
        return account.updateAddress(id, body.toData(), body.isDefault());
    }

    @DeleteMapping("/addresses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Eliminar una dirección propia")
    void delete(@PathVariable UUID id) {
        account.deleteAddress(id);
    }
}
