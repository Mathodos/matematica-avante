(function() {
    const campo = document.getElementById("campoBuscaAjuda");
    const limpar = document.getElementById("limparBuscaAjuda");
    const resultado = document.getElementById("resultadoBuscaAjuda");
    const semResultados = document.getElementById("ajudaSemResultados");
    const categorias = Array.from(document.querySelectorAll("[data-categoria]"));

    function normalizar(texto) {
        return String(texto || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase("pt-BR")
            .trim();
    }

    function pesquisar() {
        const termo = normalizar(campo.value);
        let perguntasVisiveis = 0;

        categorias.forEach(function(categoria) {
            const perguntas = Array.from(categoria.querySelectorAll("[data-pergunta]"));
            let visiveisNaCategoria = 0;

            perguntas.forEach(function(pergunta) {
                const corresponde = !termo || normalizar(pergunta.textContent).includes(termo);
                pergunta.hidden = !corresponde;
                if (corresponde) {
                    visiveisNaCategoria++;
                    perguntasVisiveis++;
                } else {
                    pergunta.open = false;
                }
            });

            categoria.hidden = visiveisNaCategoria === 0;
        });

        limpar.hidden = !campo.value;
        semResultados.hidden = perguntasVisiveis !== 0;
        resultado.textContent = termo
            ? perguntasVisiveis + (perguntasVisiveis === 1 ? " dúvida encontrada." : " dúvidas encontradas.")
            : "";
    }

    campo.addEventListener("input", pesquisar);
    limpar.addEventListener("click", function() {
        campo.value = "";
        pesquisar();
        campo.focus();
    });

    document.querySelectorAll("[data-abrir-pergunta]").forEach(function(botao) {
        botao.addEventListener("click", function() {
            const pergunta = document.getElementById(botao.dataset.abrirPergunta);
            if (!pergunta) return;
            campo.value = "";
            pesquisar();
            pergunta.open = true;
            pergunta.scrollIntoView({ behavior: "smooth", block: "center" });
            pergunta.querySelector("summary").focus({ preventScroll: true });
        });
    });

    pesquisar();
    if (window.lucide && typeof window.lucide.createIcons === "function") {
        window.lucide.createIcons();
    }
})();