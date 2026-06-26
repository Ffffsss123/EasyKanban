package domain

type CompanyRole string

const (
	CompanyRoleAdmin CompanyRole = "admin"
	CompanyRoleUser  CompanyRole = "user"
)

func (role CompanyRole) Valid() bool {
	switch role {
	case CompanyRoleAdmin, CompanyRoleUser:
		return true
	default:
		return false
	}
}

func (role CompanyRole) CanAdministerCompany() bool {
	return role == CompanyRoleAdmin
}

type ProjectRole string

const (
	ProjectRoleOwner   ProjectRole = "owner"
	ProjectRoleManager ProjectRole = "manager"
	ProjectRoleMember  ProjectRole = "member"
)

func (role ProjectRole) Valid() bool {
	switch role {
	case ProjectRoleOwner, ProjectRoleManager, ProjectRoleMember:
		return true
	default:
		return false
	}
}

func (role ProjectRole) Assignable() bool {
	switch role {
	case ProjectRoleManager, ProjectRoleMember:
		return true
	default:
		return false
	}
}

func (role ProjectRole) CanAdministerProject() bool {
	return role == ProjectRoleOwner || role == ProjectRoleManager
}

type ProjectMemberGuardReason string

const (
	ProjectMemberGuardReasonSelf  ProjectMemberGuardReason = "self"
	ProjectMemberGuardReasonOwner ProjectMemberGuardReason = "owner"
)

type ProjectMemberMutationPermission struct {
	CanUpdateRole bool
	CanRemove     bool
	GuardReason   *ProjectMemberGuardReason
}

func ProjectMemberPermission(actorID string, canManage bool, target ProjectMembership) ProjectMemberMutationPermission {
	if !canManage {
		return ProjectMemberMutationPermission{}
	}

	var reason *ProjectMemberGuardReason
	switch {
	case target.UserID == actorID:
		reasonValue := ProjectMemberGuardReasonSelf
		reason = &reasonValue
	case target.Role == ProjectRoleOwner:
		reasonValue := ProjectMemberGuardReasonOwner
		reason = &reasonValue
	}
	if reason != nil {
		return ProjectMemberMutationPermission{GuardReason: reason}
	}
	return ProjectMemberMutationPermission{
		CanUpdateRole: true,
		CanRemove:     true,
	}
}

func ProjectMemberPermissions(actorID string, canManage bool, memberships []ProjectMembership) map[string]ProjectMemberMutationPermission {
	permissions := make(map[string]ProjectMemberMutationPermission, len(memberships))
	for _, membership := range memberships {
		permissions[membership.UserID] = ProjectMemberPermission(actorID, canManage, membership)
	}
	return permissions
}
