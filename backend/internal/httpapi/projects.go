package httpapi

import (
	"net/http"
	"strconv"

	"kompleteflow/backend/internal/app"

	"github.com/gin-gonic/gin"
)

func (s *Server) listProjects(c *gin.Context) {
	archived, err := parseOptionalBoolQuery(c.Query("archived"))
	if err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	projects, err := s.service.ListProjectsForActor(currentActor(c), c.Query("companyId"), archived)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"projects": projects})
}

func (s *Server) createProject(c *gin.Context) {
	var input app.CreateProjectInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	project, err := s.service.CreateProjectForActor(c.Request.Context(), currentActor(c), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, project)
}

func (s *Server) updateProject(c *gin.Context) {
	var input app.UpdateProjectInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	project, err := s.service.UpdateProjectForActor(currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, project)
}

func (s *Server) deleteProject(c *gin.Context) {
	if err := s.service.DeleteProjectForActor(currentActor(c), c.Param("id")); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) projectSnapshot(c *gin.Context) {
	snapshot, err := s.service.ProjectSnapshotForActor(currentActor(c), c.Param("id"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, snapshot)
}

func parseOptionalBoolQuery(value string) (bool, error) {
	if value == "" {
		return false, nil
	}
	return strconv.ParseBool(value)
}

func (s *Server) addProjectMember(c *gin.Context) {
	var input app.ProjectMemberInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.AddProjectMemberForActor(c.Request.Context(), currentActor(c), c.Param("id"), input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) updateProjectMemberRole(c *gin.Context) {
	var input app.ProjectMemberRoleInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.UpdateProjectMemberRoleForActor(currentActor(c), c.Param("id"), c.Param("userID"), input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) createProjectInvitation(c *gin.Context) {
	var input app.ProjectInvitationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	if err := s.service.CreateProjectInvitationForActor(c.Request.Context(), currentActor(c), c.Param("id"), input); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) removeProjectMember(c *gin.Context) {
	if err := s.service.RemoveProjectMemberForActor(currentActor(c), c.Param("id"), c.Param("userID")); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) stages(c *gin.Context) {
	stages, err := s.service.StagesForActor(currentActor(c), c.Param("id"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"stages": stages})
}

func (s *Server) updateStages(c *gin.Context) {
	var input app.UpdateStagesInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	stages, err := s.service.UpdateStagesForActor(currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"stages": stages})
}
