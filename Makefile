.PHONY: check syntax-check test build-docs demo

check: syntax-check
	node scripts/check.mjs
	node --test tests/*.test.mjs

syntax-check:
	@for f in bin/*.mjs src/*.mjs scripts/*.mjs web/js/*.js tests/*.mjs; do \
		node --check "$$f"; \
	done

test:
	node --test tests/*.test.mjs

build-docs:
	node scripts/build-docs.mjs

demo:
	node bin/git-wrapped.mjs --demo --out ./git-wrapped-report
