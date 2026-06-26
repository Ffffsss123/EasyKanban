package httpapi

import (
	"net/http"

	"kompleteflow/backend/internal/app"

	"github.com/gin-gonic/gin"
)

func (s *Server) listCompanies(c *gin.Context) {
	companies, err := s.service.ListCompanies(currentActor(c).User.ID)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"companies": companies})
}

func (s *Server) createCompany(c *gin.Context) {
	var input app.CreateCompanyInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	company, err := s.service.CreateCompanyForActor(c.Request.Context(), currentActor(c), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, company)
}

func (s *Server) sendDigest(c *gin.Context) {
	var input app.DigestDeliveryInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	delivery, err := s.service.SendDigestDeliveryForActor(currentActor(c), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, delivery)
}

func (s *Server) listCompanyMembers(c *gin.Context) {
	input, ok := companyMembersPageInputFromRequest(c)
	if !ok {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	members, err := s.service.CompanyMembersForActor(c.Request.Context(), currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, members)
}

func (s *Server) listProjectCompanyMembers(c *gin.Context) {
	input, ok := companyMembersPageInputFromRequest(c)
	if !ok {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	members, err := s.service.ProjectCompanyMembersForActor(c.Request.Context(), currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, members)
}

func companyMembersPageInputFromRequest(c *gin.Context) (app.CompanyMembersPageInput, bool) {
	var input app.CompanyMembersPageInput
	if err := c.ShouldBindQuery(&input); err != nil {
		return app.CompanyMembersPageInput{}, false
	}
	if input.Limit < 0 || input.Offset < 0 {
		return app.CompanyMembersPageInput{}, false
	}
	return input, true
}

func (s *Server) createCompanyInvitation(c *gin.Context) {
	var input app.CompanyInvitationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.CreateCompanyInvitationForActor(c.Request.Context(), currentActor(c), c.Param("id"), input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) createCompanyInvitationsBulk(c *gin.Context) {
	var input app.CompanyBulkInvitationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	summary, err := s.service.CreateCompanyInvitationsBulkForActor(c.Request.Context(), currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, summary)
}

func (s *Server) updateCompanyMemberRole(c *gin.Context) {
	var input app.CompanyMemberRoleInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.UpdateCompanyMemberRoleForActor(c.Request.Context(), currentActor(c), c.Param("id"), c.Param("userID"), input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
