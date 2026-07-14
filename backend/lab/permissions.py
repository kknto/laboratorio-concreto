from rest_framework import permissions


ADMIN = "Administrador"
QUALITY = "Calidad"
LAB_MANAGER = "Jefe de laboratorio"
FIELD_TECH = "Tecnico de campo"
LAB_TECH = "Tecnico de laboratorio"
CAPTURIST = "Capturista"
REVIEWER = "Revisor"
CLIENT = "Cliente/consulta"

APPROVER_ROLES = {ADMIN, QUALITY, LAB_MANAGER, REVIEWER}
TECHNICAL_ROLES = {ADMIN, LAB_MANAGER, FIELD_TECH, LAB_TECH, CAPTURIST}
MASTER_DATA_ROLES = {ADMIN, LAB_MANAGER, CAPTURIST}
QUALITY_ROLES = {ADMIN, QUALITY, LAB_MANAGER}


def has_any_role(user, roles):
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return user.groups.filter(name__in=roles).exists()


def can_approve(user):
    return has_any_role(user, APPROVER_ROLES)


class RolePermission(permissions.BasePermission):
    """
    Enforces authentication for every API request and role checks for writes.

    Safe methods are available to any authenticated user. Write/custom actions
    must declare allowed roles through `role_permissions` or `write_roles` on
    the viewset.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.method in permissions.SAFE_METHODS:
            read_roles = getattr(view, "read_roles", None)
            return True if read_roles is None else has_any_role(request.user, read_roles)

        action = getattr(view, "action", None)
        role_permissions = getattr(view, "role_permissions", {})
        allowed_roles = role_permissions.get(action)
        if allowed_roles is None:
            allowed_roles = getattr(view, "write_roles", {ADMIN})
        return has_any_role(request.user, allowed_roles)
