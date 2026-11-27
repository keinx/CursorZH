package locator

import (
	"path/filepath"
	"testing"
)

func TestConfigRoundTrip(t *testing.T) {
	dir := t.TempDir()
	cfg := filepath.Join(dir, "cursor-zh.json")
	want := `D:\Program Files\cursor\Cursor.exe`
	if err := SaveConfig(cfg, want); err != nil {
		t.Fatal(err)
	}
	got, err := LoadConfig(cfg)
	if err != nil || got != want {
		t.Fatalf("got %q (err=%v), want %q", got, err, want)
	}
}
