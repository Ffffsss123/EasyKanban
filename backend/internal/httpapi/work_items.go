package httpapi

import (
	"net/http"
	"strings"

	"kompleteflow/backend/internal/app"

	"github.com/gin-gonic/gin"
)

func (s *Server) createItem(c *gin.Context) {
	var input app.CreateItemInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	item, err := s.service.CreateItemForActor(currentActor(c), c.Param("id"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, item)
}

func (s *Server) updateItem(c *gin.Context) {
	var input app.UpdateItemInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	item, err := s.service.UpdateItemForActor(currentActor(c), c.Param("id"), c.Param("itemID"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (s *Server) moveItem(c *gin.Context) {
	var input app.MoveItemInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	item, err := s.service.MoveItemForActor(currentActor(c), c.Param("id"), c.Param("itemID"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (s *Server) duplicateItem(c *gin.Context) {
	item, err := s.service.DuplicateItemForActor(currentActor(c), c.Param("id"), c.Param("itemID"))
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, item)
}

func (s *Server) deleteItem(c *gin.Context) {
	if err := s.service.DeleteItemForActor(currentActor(c), c.Param("id"), c.Param("itemID")); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) uploadAttachment(c *gin.Context) {
	fileName := strings.TrimSpace(c.GetHeader("X-KompleteFlow-File-Name"))
	if fileName == "" {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	payload, sizeBytes, err := s.readUploadPayload(c, s.attachmentMaxBytes)
	if err != nil {
		s.abortError(c, err)
		return
	}
	attachment, err := s.service.UploadAttachmentForActor(currentActor(c), c.Param("id"), c.Param("itemID"), app.UploadAttachmentInput{
		FileName:    fileName,
		ContentType: c.GetHeader("Content-Type"),
		SizeBytes:   sizeBytes,
		Data:        payload,
		Source:      c.GetHeader("X-KompleteFlow-Attachment-Source"),
	})
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, attachment)
}

func (s *Server) deleteAttachment(c *gin.Context) {
	if err := s.service.DeleteAttachmentForActor(currentActor(c), c.Param("id"), c.Param("itemID"), c.Param("attachmentID")); err != nil {
		s.abortError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) addComment(c *gin.Context) {
	var input app.CommentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		s.abortError(c, app.ErrBadRequest)
		return
	}
	comment, err := s.service.AddCommentForActor(currentActor(c), c.Param("id"), c.Param("itemID"), input)
	if err != nil {
		s.abortError(c, err)
		return
	}
	c.JSON(http.StatusCreated, comment)
}
