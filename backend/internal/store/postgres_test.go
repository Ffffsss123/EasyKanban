package store

import "testing"

func TestMarshalJSONParamReturnsJSONString(t *testing.T) {
	got, err := marshalJSONParam(map[string]any{
		"project_id":    "prj_123",
		"name":          "Probe",
		"owner_user_id": "usr_123",
	})
	if err != nil {
		t.Fatalf("marshal json param: %v", err)
	}
	want := `{"name":"Probe","owner_user_id":"usr_123","project_id":"prj_123"}`
	if got != want {
		t.Fatalf("marshal json param = %q, want %q", got, want)
	}
}
