package config

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/joho/godotenv"
)

var dotenvLoad = godotenv.Load

func LoadLocalEnv() error {
	cwd, err := os.Getwd()
	if err != nil {
		return fmt.Errorf("resolve working directory: %w", err)
	}
	return loadLocalEnvFromDir(cwd, dotenvLoad)
}

func loadLocalEnvFromDir(dir string, load func(...string) error) error {
	candidates := []string{
		filepath.Join(dir, ".env.local"),
		filepath.Join(dir, ".env"),
	}

	files := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		info, err := os.Stat(candidate)
		switch {
		case err == nil && !info.IsDir():
			files = append(files, candidate)
		case errors.Is(err, os.ErrNotExist):
			continue
		case err != nil:
			return fmt.Errorf("stat %s: %w", candidate, err)
		}
	}
	if len(files) == 0 {
		return nil
	}
	if err := load(files...); err != nil {
		return fmt.Errorf("load local env files: %w", err)
	}
	return nil
}
