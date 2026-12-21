(function() {
    const campo = document.getElementById("campoBuscaAjuda");
    const limpar = document.getElementById("limparBuscaAjuda");
    const resultado = document.getElementById("resultadoBuscaAjuda");
    const semResultados = document.getElementById("ajudaSemResultados");
    const categorias = Array.from(document.querySelectorAll("[data-categoria]"));
    const populares = document.querySelector(".ajuda-populares");
    const contato = document.querySelector(".ajuda-contato");
    const tituloCategorias = document.querySelector(".ajuda-categorias > .ajuda-titulo-secao");

    function normalizar(texto) {
        return String(texto || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase("pt-BR")
            .trim();
    }

    const cardResultados = document.getElementById("cardResultadosAjuda");
    const listaResultados = document.getElementById("listaResultadosAjuda");
    const contadorResultados = document.getElementById("contadorResultadosAjuda");
    const textoSemResultados = document.getElementById("textoSemResultadosAjuda");
    const botaoContatoSemResultados = semResultados?.querySelector(".ajuda-sem-resultados-botao");

    // script.js declara o cliente com let no escopo global. Nesse caso ele
    // pode ser acessado por outros scripts clássicos, mas não por window.
    function obterClienteSupabase() {
        if (typeof supabaseClient !== "undefined" && supabaseClient) return supabaseClient;
        return window.supabaseClient || null;
    }

    function pesquisar() {
        const termoOriginal = campo.value.trim();
        const termo = normalizar(termoOriginal);
        const palavras = termo.match(/[\p{L}\p{N}]+/gu) || [];
        const emModoBusca = termoOriginal.length > 0;
        const pesquisaValida = palavras.length > 0;
        const encontrados = [];

        categorias.forEach(function(categoria) {
            const perguntas = Array.from(categoria.querySelectorAll("[data-pergunta]"));
            const tituloCategoria = normalizar(
                categoria.querySelector(".ajuda-categoria-titulo h3")?.textContent || ""
            );

            perguntas.forEach(function(pergunta) {
                const tituloPergunta = normalizar(
                    pergunta.querySelector("summary")?.textContent || ""
                );
                const textoResposta = pergunta.querySelector(":scope > p")?.textContent || "";
                const conteudoPesquisavel = tituloCategoria + " " + tituloPergunta + " " + normalizar(textoResposta);
                const palavrasDoConteudo = conteudoPesquisavel.match(/[\p{L}\p{N}]+/gu) || [];
                // Cada termo precisa corresponder ao início de uma palavra diferente.
                const palavrasDisponiveis = palavrasDoConteudo.slice();
                const corresponde = !emModoBusca || (
                    pesquisaValida &&
                    palavras.slice().sort(function(a, b) {
                        return b.length - a.length;
                    }).every(function(palavra) {
                        const indice = palavrasDisponiveis.findIndex(function(palavraDoConteudo) {
                            return palavraDoConteudo.startsWith(palavra);
                        });
                        if (indice === -1) return false;
                        palavrasDisponiveis.splice(indice, 1);
                        return true;
                    })
                );

                pergunta.hidden = emModoBusca;
                if (emModoBusca) pergunta.open = false;
                if (corresponde && emModoBusca) encontrados.push(pergunta);
            });

            categoria.hidden = emModoBusca;
        });

        if (listaResultados) {
            listaResultados.replaceChildren();
            encontrados.forEach(function(pergunta) {
                const item = document.createElement("details");
                item.className = "ajuda-resultado-item";

                const titulo = document.createElement("summary");
                titulo.textContent = pergunta.querySelector("summary")?.textContent.trim() || "";

                const resposta = document.createElement("p");
                const textoResposta = pergunta.querySelector(":scope > p");
                resposta.textContent = textoResposta ? textoResposta.textContent.trim() : "Resposta não disponível.";

                item.append(titulo, resposta);
                listaResultados.appendChild(item);
            });
        }

        const total = encontrados.length;
        if (cardResultados) cardResultados.hidden = !emModoBusca || total === 0;
        if (contadorResultados) {
            contadorResultados.textContent = total + (total === 1 ? " resultado" : " resultados");
        }
        if (populares) populares.hidden = emModoBusca;
        if (contato) contato.hidden = emModoBusca;
        if (tituloCategorias) tituloCategorias.hidden = emModoBusca;
        limpar.hidden = !campo.value;
        semResultados.hidden = !emModoBusca || total > 0;
        if (!emModoBusca) {
            resultado.textContent = "";
            if (textoSemResultados) textoSemResultados.textContent = "Tente pesquisar com outras palavras ou converse diretamente com a equipe do Matemática Avante.";
            if (botaoContatoSemResultados) botaoContatoSemResultados.hidden = false;
        } else if (!pesquisaValida) {
            resultado.textContent = "Digite pelo menos uma letra ou número para pesquisar.";
            if (textoSemResultados) textoSemResultados.textContent = "Use letras ou números para fazer sua pesquisa.";
            if (botaoContatoSemResultados) botaoContatoSemResultados.hidden = true;
        } else if (total === 0) {
            resultado.textContent = "Nenhum resultado encontrado. Tente outras palavras.";
            if (textoSemResultados) textoSemResultados.textContent = "Tente termos mais simples ou palavras relacionadas à sua dúvida. Se precisar, converse diretamente com a equipe.";
            if (botaoContatoSemResultados) botaoContatoSemResultados.hidden = false;
        } else {
            resultado.textContent = total + (total === 1 ? " resultado encontrado." : " resultados encontrados.");
            if (botaoContatoSemResultados) botaoContatoSemResultados.hidden = false;
        }

        if (emModoBusca && total === 0 && window.lucide) {
        if (emModoBusca && total === 0 && window.lucide) {
            window.lucide.createIcons();
        }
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


    const botaoAbrirFeedback = document.getElementById("botaoAbrirFeedback");
    const formularioFeedback = document.getElementById("formularioFeedback");
    const botaoEnviarFeedback = document.getElementById("botaoEnviarFeedback");
    const descricaoFeedback = document.getElementById("descricaoFeedback");
    const contagemDescricaoFeedback = document.getElementById("contagemDescricaoFeedback");
    const statusFeedback = document.getElementById("statusFeedback");

    function mostrarStatusFeedback(mensagem, erro = false) {
        if (!statusFeedback) return;
        statusFeedback.hidden = !mensagem;
        statusFeedback.textContent = mensagem || "";
        statusFeedback.classList.toggle("erro", Boolean(erro));
    }

    if (botaoAbrirFeedback && formularioFeedback) {
        botaoAbrirFeedback.addEventListener("click", () => {
            const abrir = formularioFeedback.hidden;
            formularioFeedback.hidden = !abrir;
            botaoAbrirFeedback.setAttribute("aria-expanded", String(abrir));
            if (abrir) document.getElementById("categoriaFeedback")?.focus();
            else mostrarStatusFeedback("");
        });
    }

    if (descricaoFeedback && contagemDescricaoFeedback) {
        descricaoFeedback.addEventListener("input", () => {
            contagemDescricaoFeedback.textContent = descricaoFeedback.value.length + "/2000";
        });
    }

    if (formularioFeedback) {
        formularioFeedback.addEventListener("submit", async evento => {
            evento.preventDefault();
            const cliente = obterClienteSupabase();
            const categoriaElemento = document.getElementById("categoriaFeedback");
            const assuntoElemento = document.getElementById("assuntoFeedback");
            if (!cliente || !botaoEnviarFeedback || !categoriaElemento || !assuntoElemento || !descricaoFeedback) {
                mostrarStatusFeedback("Não foi possível conectar ao sistema. Verifique sua conexão e tente novamente.", true);
                return;
            }
            const categoria = categoriaElemento.value;
            const assunto = assuntoElemento.value.trim();
            const descricao = descricaoFeedback.value.trim();
            if (assunto.length < 3 || descricao.length < 10) {
                mostrarStatusFeedback("Confira o assunto e escreva uma descrição com pelo menos 10 caracteres.", true);
                return;
            }
            botaoEnviarFeedback.disabled = true;
            botaoEnviarFeedback.textContent = "Enviando...";
            mostrarStatusFeedback("");
            try {
                const { data, error } = await cliente.rpc("submit_platform_feedback", {
                    p_category: categoria, p_subject: assunto, p_description: descricao
                });
                if (error) throw error;
                if (!data) throw new Error("O sistema não confirmou o recebimento do feedback.");
                formularioFeedback.reset();
                contagemDescricaoFeedback.textContent = "0/2000";
                mostrarStatusFeedback("Feedback enviado com sucesso! Agradecemos por contribuir para a evolução do Matemática Avante.");
            } catch (erro) {
                console.error("Erro ao enviar feedback:", erro);
                mostrarStatusFeedback("Não foi possível enviar seu feedback. Verifique sua conexão e tente novamente.", true);
            } finally {
                botaoEnviarFeedback.disabled = false;
                botaoEnviarFeedback.textContent = "Enviar feedback";
            }
        });
    }

    const botaoAbrirRelatoBug = document.getElementById("botaoAbrirRelatoBug");
    const formularioRelatoBug = document.getElementById("formularioRelatoBug");
    const botaoEnviarRelatoBug = document.getElementById("botaoEnviarRelatoBug");
    const descricaoRelatoBug = document.getElementById("descricaoRelatoBug");
    const contagemDescricaoRelatoBug = document.getElementById("contagemDescricaoRelatoBug");
    const statusRelatoBug = document.getElementById("statusRelatoBug");

    function mostrarStatusRelatoBug(mensagem, erro = false) {
        if (!statusRelatoBug) return;
        statusRelatoBug.hidden = !mensagem;
        statusRelatoBug.textContent = mensagem || "";
        statusRelatoBug.classList.toggle("erro", Boolean(erro));
    }

    if (botaoAbrirRelatoBug && formularioRelatoBug) {
        botaoAbrirRelatoBug.addEventListener("click", () => {
            const abrir = formularioRelatoBug.hidden;
            formularioRelatoBug.hidden = !abrir;
            botaoAbrirRelatoBug.setAttribute("aria-expanded", String(abrir));
            if (abrir) document.getElementById("areaRelatoBug")?.focus();
            else mostrarStatusRelatoBug("");
        });
    }

    const areaRelatoBug = document.getElementById("areaRelatoBug");

    function atualizarLimiteRelatoBug() {
        if (!descricaoRelatoBug || !contagemDescricaoRelatoBug || !areaRelatoBug) return;
        const prefixo = "Área: " + areaRelatoBug.value + "\n\n";
        const limite = Math.max(0, 2000 - prefixo.length);
        descricaoRelatoBug.maxLength = limite;
        if (descricaoRelatoBug.value.length > limite) {
            descricaoRelatoBug.value = descricaoRelatoBug.value.slice(0, limite);
        }
        contagemDescricaoRelatoBug.textContent = descricaoRelatoBug.value.length + "/" + limite;
    }

    if (descricaoRelatoBug && contagemDescricaoRelatoBug && areaRelatoBug) {
        descricaoRelatoBug.addEventListener("input", atualizarLimiteRelatoBug);
        areaRelatoBug.addEventListener("change", atualizarLimiteRelatoBug);
        atualizarLimiteRelatoBug();
    }

    if (formularioRelatoBug) {
        formularioRelatoBug.addEventListener("submit", async evento => {
            evento.preventDefault();
            const cliente = obterClienteSupabase();
            const areaElemento = document.getElementById("areaRelatoBug");
            const assuntoElemento = document.getElementById("assuntoRelatoBug");
            if (!cliente || !botaoEnviarRelatoBug || !areaElemento || !assuntoElemento || !descricaoRelatoBug) {
                mostrarStatusRelatoBug("Não foi possível conectar ao sistema. Verifique sua conexão e tente novamente.", true);
                return;
            }
            const area = areaElemento.value;
            const assunto = assuntoElemento.value.trim();
            const descricao = descricaoRelatoBug.value.trim();
            const descricaoCompleta = "Área: " + area + "\n\n" + descricao;
            if (assunto.length < 3 || descricao.length < 10 || descricaoCompleta.length > 2000) {
                mostrarStatusRelatoBug("Confira o assunto e a descrição. O relato deve ter entre 10 e 2.000 caracteres no total.", true);
                return;
            }
            botaoEnviarRelatoBug.disabled = true;
            botaoEnviarRelatoBug.textContent = "Enviando...";
            mostrarStatusRelatoBug("");
            try {
                const { data, error } = await cliente.rpc("submit_platform_feedback", {
                    p_category: "bug", p_subject: assunto, p_description: descricaoCompleta
                });
                if (error) throw error;
                if (!data) throw new Error("O sistema não confirmou o recebimento do relato.");
                formularioRelatoBug.reset();
                atualizarLimiteRelatoBug();
                mostrarStatusRelatoBug("Relato enviado com sucesso! Obrigado por ajudar a melhorar o Matemática Avante.");
            } catch (erro) {
                console.error("Erro ao enviar relato de problema:", erro);
                mostrarStatusRelatoBug("Não foi possível enviar seu relato. Verifique sua conexão e tente novamente.", true);
            } finally {
                botaoEnviarRelatoBug.disabled = false;
                botaoEnviarRelatoBug.textContent = "Enviar relato";
            }
        });
    }

    pesquisar();
    if (window.lucide && typeof window.lucide.createIcons === "function") {
        window.lucide.createIcons();
    }
})();