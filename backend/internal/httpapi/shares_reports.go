package httpapi

import (
	"github.com/gin-gonic/gin"
	"kompleteflow/backend/internal/app"
	"net/http"
)

func (s *Server) createProjectShare(c *gin.Context) {
	var input app.ShareInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	share, err := s.service.CreateProjectShareForActor(currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, share)
}
func (s *Server) listMyProjectShares(c *gin.Context) {
	shares, err := s.service.ProjectSharesForActor(currentActor(c), c.Param("id"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"shares": shares})
}
func (s *Server) revokeProjectShare(c *gin.Context) {
	if err := s.service.RevokeProjectShareForActor(currentActor(c), c.Param("id"), c.Param("shareID")); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
func (s *Server) projectShare(c *gin.Context) {
	view, err := s.service.ProjectShare(c.Param("token"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, view)
}
func (s *Server) report(c *gin.Context) {
	report, err := s.service.CompanyReportForActor(currentActor(c), c.Query("companyId"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, report)
}
func (s *Server) audit(c *gin.Context) {
	audit, err := s.service.CompanyAuditForActor(currentActor(c), c.Query("companyId"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, audit)
}
func (s *Server) operations(c *gin.Context) {
	operations, err := s.service.CompanyOperationsForActor(currentActor(c), c.Query("companyId"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, operations)
}
