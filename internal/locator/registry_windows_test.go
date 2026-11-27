//go:build windows

package locator

import "testing"

func TestExpandWinEnv(t *testing.T) {
	t.Setenv("CURSORZH_TEST_DIR", `C:\Users\demo\AppData\Local`)
	got := expandWinEnv(`%CURSORZH_TEST_DIR%\Programs\cursor\Cursor.exe`)
	want := `C:\Users\demo\AppData\Local\Programs\cursor\Cursor.exe`
	if got != want {
		t.Fatalf("expandWinEnv got %q, want %q", got, want)
	}
}
