package domain

import "testing"

func TestProjectMemberPermissionAppliesDomainGuards(t *testing.T) {
	self := ProjectMemberPermission("usr_owner", true, ProjectMembership{
		UserID: "usr_owner",
		Role:   ProjectRoleOwner,
	})
	if self.CanUpdateRole || self.CanRemove || self.GuardReason == nil || *self.GuardReason != ProjectMemberGuardReasonSelf {
		t.Fatalf("expected self guard, got %#v", self)
	}

	owner := ProjectMemberPermission("usr_manager", true, ProjectMembership{
		UserID: "usr_owner",
		Role:   ProjectRoleOwner,
	})
	if owner.CanUpdateRole || owner.CanRemove || owner.GuardReason == nil || *owner.GuardReason != ProjectMemberGuardReasonOwner {
		t.Fatalf("expected owner guard, got %#v", owner)
	}

	member := ProjectMemberPermission("usr_manager", true, ProjectMembership{
		UserID: "usr_member",
		Role:   ProjectRoleMember,
	})
	if !member.CanUpdateRole || !member.CanRemove || member.GuardReason != nil {
		t.Fatalf("expected mutable member, got %#v", member)
	}
}
