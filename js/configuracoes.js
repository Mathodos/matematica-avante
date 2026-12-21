(function() {
    const status = document.getElementById("configStatus");
    const campos = {
        notifications: document.getElementById("configNotificacoes"),
        push: document.getElementById("configPushNotifications"),
        student: document.getElementById("configAmizadeAluno"),
        teacher: document.getElementById("configAmizadeProfessor"),
        dev: document.getElementById("configAmizadeDev"),
        online: document.getElementById("configStatusOnline"),
        language: document.getElementById("configIdioma")
    };

    const padrao = {
        theme: ["claro", "escuro", "dispositivo"].includes(localStorage.getItem("tema"))
            ? localStorage.getItem("tema")
            : "dispositivo",
        text_size: Math.min(5, Math.max(1, Number(localStorage.getItem("tamanhoTexto") || 3))),
        site_notifications_enabled: true,
        push_notifications_enabled: false,
        push_prompt_seen: false,
        allow_friend_requests_from_student: true,
        allow_friend_requests_from_teacher: true,
        allow_friend_requests_from_dev: true,
        show_online_status: true,
        language: "pt-BR"
    };

    let configuracoes = { ...padrao };
    let salvando = false;

    function mostrarStatus() {
        // As demais configurações não exibem mensagens na página.
    }

    function mostrarStatusCache(mensagem, erro) {
        if (!status) return;
        status.hidden = false;
        status.textContent = mensagem;
        status.classList.toggle("erro", Boolean(erro));
    }

    const preferenciaDispositivo = window.matchMedia("(prefers-color-scheme: dark)");

    function aplicarTema(tema) {
        const temaEscuro = tema === "escuro" ||
            (tema === "dispositivo" && preferenciaDispositivo.matches);

        document.body.classList.toggle("modo-escuro", temaEscuro);
        localStorage.setItem("tema", tema);

        document.querySelectorAll("[data-theme-choice]").forEach(botao => {
            botao.classList.toggle("ativo", botao.dataset.themeChoice === tema);
            botao.setAttribute("aria-pressed", String(botao.dataset.themeChoice === tema));
        });
    }

    preferenciaDispositivo.addEventListener("change", function(evento) {
        if (configuracoes.theme === "dispositivo") {
            document.body.classList.toggle("modo-escuro", evento.matches);
        }
    });

    function aplicarTamanho(tamanho) {
        const valor = Math.min(5, Math.max(1, Number(tamanho) || 3));
        const escalas = { 1: "0.88", 2: "0.94", 3: "1", 4: "1.08", 5: "1.16" };
        document.documentElement.style.setProperty("--escala-texto", escalas[valor]);
        document.documentElement.dataset.tamanhoTexto = String(valor);
        localStorage.setItem("tamanhoTexto", String(valor));
        document.querySelectorAll("[data-text-size]").forEach(botao => {
            botao.classList.toggle("ativo", Number(botao.dataset.textSize) === valor);
            botao.setAttribute("aria-pressed", String(Number(botao.dataset.textSize) === valor));
        });
    }

    function preencherInterface() {
        aplicarTema(configuracoes.theme);
        aplicarTamanho(configuracoes.text_size);
        campos.notifications.checked = configuracoes.site_notifications_enabled;
        campos.push.checked = Boolean(configuracoes.push_notifications_enabled);
        campos.student.checked = configuracoes.allow_friend_requests_from_student;
        campos.teacher.checked = configuracoes.allow_friend_requests_from_teacher;
        campos.dev.checked = configuracoes.allow_friend_requests_from_dev;
        campos.online.checked = configuracoes.show_online_status;
        campos.language.value = configuracoes.language;
    }

    async function salvarAlteracoes(alteracoes) {
        if (salvando) return;
        salvando = true;
        const anterior = { ...configuracoes };
        configuracoes = { ...configuracoes, ...alteracoes };
        preencherInterface();

        try {
            const { data: { user }, error: erroUsuario } = await supabaseClient.auth.getUser();
            if (erroUsuario || !user) throw erroUsuario || new Error("Sessão não encontrada.");

            const { error } = await supabaseClient
                .from("user_settings")
                .upsert({ user_id: user.id, ...configuracoes, updated_at: new Date().toISOString() }, { onConflict: "user_id" });

            if (error) throw error;
            if (Object.prototype.hasOwnProperty.call(alteracoes, "show_online_status")) {
                localStorage.setItem(
                    "ma:showOnlineStatus:" + user.id,
                    String(configuracoes.show_online_status)
                );
                window.dispatchEvent(new CustomEvent("ma:status-online-configurado", {
                    detail: { enabled: configuracoes.show_online_status }
                }));
            }
            mostrarStatus("Configurações salvas.");
        } catch (erro) {
            console.error("Erro ao salvar configurações:", erro);
            configuracoes = anterior;
            preencherInterface();
            mostrarStatus("Não foi possível salvar. Suas alterações foram revertidas.", true);
        } finally {
            salvando = false;
        }
    }

    async function atualizarControlePush() {
        if (!campos.push) return;
        if (!window.maPushNotifications || !window.maPushNotifications.suportado()) {
            campos.push.checked = false;
            campos.push.disabled = true;
            return;
        }
        try {
            const inscrito = await window.maPushNotifications.estaRegistradoParaUsuario();
            campos.push.checked = Boolean(configuracoes.push_notifications_enabled && inscrito);
            campos.push.disabled = false;
        } catch (erro) {
            console.error("Erro ao verificar inscrição push:", erro);
            campos.push.checked = false;
        }
    }

    function mostrarListaBloqueadosVazia(mensagem) {
        const lista = document.getElementById("listaUsuariosBloqueados");
        if (!lista) return;
        lista.replaceChildren();
        const texto = document.createElement("p");
        texto.className = "config-lista-bloqueados-vazia";
        texto.textContent = mensagem;
        lista.appendChild(texto);
    }

    async function carregarUsuariosBloqueados() {
        const lista = document.getElementById("listaUsuariosBloqueados");
        if (!lista) return;

        try {
            const { data: { user }, error: erroUsuario } = await supabaseClient.auth.getUser();
            if (erroUsuario || !user) throw erroUsuario || new Error("Sessão não encontrada.");

            const { data, error } = await supabaseClient.rpc("get_my_blocked_chat_users");
            if (error) throw error;

            lista.replaceChildren();
            if (!data || data.length === 0) {
                mostrarListaBloqueadosVazia("Você não bloqueou nenhum usuário.");
                return;
            }

            data.forEach(perfil => {
                const item = document.createElement("article");
                item.className = "config-bloqueado-item";

                const avatar = document.createElement("div");
                avatar.className = "config-bloqueado-avatar";
                const nome = (perfil.display_name || perfil.username || "Usuário").trim();
                const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map(parte => parte[0]).join("").toUpperCase();
                avatar.textContent = iniciais || "U";

                if (perfil.avatar_path) {
                    const url = supabaseClient.storage.from("avatars").getPublicUrl(perfil.avatar_path).data.publicUrl;
                    const imagem = document.createElement("img");
                    imagem.src = url;
                    imagem.alt = "";
                    imagem.loading = "lazy";
                    imagem.onerror = () => { imagem.remove(); avatar.textContent = iniciais || "U"; };
                    avatar.textContent = "";
                    avatar.appendChild(imagem);
                }

                const identificacao = document.createElement("div");
                identificacao.className = "config-bloqueado-identificacao";
                const nomeElemento = document.createElement("strong");
                nomeElemento.textContent = nome;
                const usuarioElemento = document.createElement("span");
                usuarioElemento.textContent = perfil.username ? "@" + perfil.username : "Conta";
                identificacao.append(nomeElemento, usuarioElemento);

                const botao = document.createElement("button");
                botao.type = "button";
                botao.className = "config-desbloquear";
                botao.textContent = "Desbloquear";
                botao.addEventListener("click", async () => {
                    if (!window.confirm("Desbloquear " + nome + "? A amizade não será restaurada automaticamente.")) return;
                    botao.disabled = true;
                    try {
                        const { error: erroDesbloqueio } = await supabaseClient.rpc(
                            "unblock_chat_user",
                            { p_contact_id: perfil.user_id }
                        );
                        if (erroDesbloqueio) throw erroDesbloqueio;
                        item.remove();
                        if (!lista.querySelector(".config-bloqueado-item")) {
                            mostrarListaBloqueadosVazia("Você não bloqueou nenhum usuário.");
                        }
                    } catch (erro) {
                        console.error("Erro ao desbloquear usuário:", erro);
                        window.alert(erro.message || "Não foi possível desbloquear este usuário.");
                        botao.disabled = false;
                    }
                });

                item.append(avatar, identificacao, botao);
                lista.appendChild(item);
            });
        } catch (erro) {
            console.error("Erro ao carregar usuários bloqueados:", erro);
            mostrarListaBloqueadosVazia("Não foi possível carregar os usuários bloqueados.");
        }
    }

    async function carregarConfiguracoes() {
        try {
            const { data: { user }, error: erroUsuario } = await supabaseClient.auth.getUser();
            if (erroUsuario || !user) throw erroUsuario || new Error("Sessão não encontrada.");

            const { data, error } = await supabaseClient
                .from("user_settings")
                .select("*")
                .eq("user_id", user.id)
                .maybeSingle();

            if (error) throw error;
            if (data) configuracoes = { ...padrao, ...data };
            preencherInterface();
            await atualizarControlePush();
            mostrarStatus("Suas preferências estão atualizadas.");
        } catch (erro) {
            console.error("Erro ao carregar configurações:", erro);
            preencherInterface();
            mostrarStatus("Não foi possível carregar as preferências da conta. As opções locais continuam disponíveis.", true);
        }
    }

    document.querySelectorAll("[data-theme-choice]").forEach(botao => {
        botao.addEventListener("click", () => salvarAlteracoes({ theme: botao.dataset.themeChoice }));
    });

    document.querySelectorAll("[data-text-size]").forEach(botao => {
        botao.addEventListener("click", () => salvarAlteracoes({ text_size: Number(botao.dataset.textSize) }));
    });

    campos.notifications.addEventListener("change", () => salvarAlteracoes({ site_notifications_enabled: campos.notifications.checked }));
    campos.push.addEventListener("change", async function () {
        const desejaAtivar = campos.push.checked;
        campos.push.disabled = true;
        try {
            if (desejaAtivar) {
                await window.maPushNotifications.ativar();
                mostrarStatus("Notificações no dispositivo ativadas.");
            } else {
                await window.maPushNotifications.desativar();
                mostrarStatus("Notificações no dispositivo desativadas.");
            }
            await carregarConfiguracoes();
        } catch (erro) {
            console.error("Erro ao alterar notificações push:", erro);
            await atualizarControlePush();
            mostrarStatus(erro.message || "Não foi possível alterar as notificações do dispositivo.", true);
        } finally {
            campos.push.disabled = false;
        }
    });
    const botaoPermissoesAmizade = document.getElementById("botaoPermissoesAmizade");
    const painelPermissoesAmizade = document.getElementById("painelPermissoesAmizade");

    if (botaoPermissoesAmizade && painelPermissoesAmizade) {
        botaoPermissoesAmizade.addEventListener("click", () => {
            const expandido = botaoPermissoesAmizade.getAttribute("aria-expanded") === "true";
            botaoPermissoesAmizade.setAttribute("aria-expanded", String(!expandido));
            painelPermissoesAmizade.hidden = expandido;

        });
    }

    const botaoUsuariosBloqueados = document.getElementById("botaoUsuariosBloqueados");
    const listaUsuariosBloqueados = document.getElementById("listaUsuariosBloqueados");

    if (botaoUsuariosBloqueados && listaUsuariosBloqueados) {
        botaoUsuariosBloqueados.addEventListener("click", () => {
            const expandido = botaoUsuariosBloqueados.getAttribute("aria-expanded") === "true";
            botaoUsuariosBloqueados.setAttribute("aria-expanded", String(!expandido));
            listaUsuariosBloqueados.hidden = expandido;
        });
    }

    campos.student.addEventListener("change", () => salvarAlteracoes({ allow_friend_requests_from_student: campos.student.checked }));
    campos.teacher.addEventListener("change", () => salvarAlteracoes({ allow_friend_requests_from_teacher: campos.teacher.checked }));
    campos.dev.addEventListener("change", () => salvarAlteracoes({ allow_friend_requests_from_dev: campos.dev.checked }));
    campos.online.addEventListener("change", () => salvarAlteracoes({ show_online_status: campos.online.checked }));
    campos.language.addEventListener("change", () => salvarAlteracoes({ language: campos.language.value }));

    document.getElementById("botaoLimparCache").addEventListener("click", async function() {
        const botao = this;
        botao.disabled = true;
        try {
            if ("caches" in window) {
                const nomes = await caches.keys();
                await Promise.all(nomes.map(nome => caches.delete(nome)));
            }
            sessionStorage.clear();
            mostrarStatusCache("Cache temporário limpo. Sua conta e seu progresso foram preservados.");
        } catch (erro) {
            console.error("Erro ao limpar cache:", erro);
            mostrarStatusCache("Não foi possível limpar todo o cache deste navegador.", true);
        } finally {
            botao.disabled = false;
        }
    });

    const botaoSairConfiguracoes = document.getElementById("botaoSairConfiguracoes");
    const botaoExcluirConta = document.getElementById("botaoExcluirConta");
    const botaoConsultarEmail = document.getElementById("botaoConsultarEmail");
    const emailContaValor = document.getElementById("emailContaValor");
    const botaoAlterarSenha = document.getElementById("botaoAlterarSenha");
    const formularioAlterarSenha = document.getElementById("formularioAlterarSenha");
    const statusConta = document.getElementById("statusConta");

    function mostrarStatusConta(mensagem, erro = false) {
        if (!statusConta) return;
        statusConta.hidden = !mensagem;
        statusConta.textContent = mensagem || "";
        statusConta.classList.toggle("erro", Boolean(erro));
    }

    async function carregarEmailVinculado() {
        if (!botaoConsultarEmail || !emailContaValor) return;
        try {
            const { data: { user }, error } = await supabaseClient.auth.getUser();
            if (error || !user) throw error || new Error("Sessão não encontrada.");
            emailContaValor.textContent = user.email || "Nenhum e-mail disponível.";
            botaoConsultarEmail.disabled = false;
            botaoConsultarEmail.addEventListener("click", () => {
                const visivel = !emailContaValor.hidden;
                emailContaValor.hidden = visivel;
                botaoConsultarEmail.textContent = visivel ? "Consultar e-mail" : "Ocultar e-mail";
            });
        } catch (erro) {
            console.error("Erro ao consultar e-mail vinculado:", erro);
            botaoConsultarEmail.disabled = true;
            mostrarStatusConta("Não foi possível consultar o e-mail vinculado.", true);
        }
    }

    if (botaoAlterarSenha && formularioAlterarSenha) {
        botaoAlterarSenha.addEventListener("click", () => {
            const expandido = botaoAlterarSenha.getAttribute("aria-expanded") === "true";
            botaoAlterarSenha.setAttribute("aria-expanded", String(!expandido));
            formularioAlterarSenha.hidden = expandido;
            if (!expandido) document.getElementById("novaSenhaConta")?.focus();
            mostrarStatusConta("");
        });

        formularioAlterarSenha.addEventListener("submit", async evento => {
            evento.preventDefault();
            const novaSenha = document.getElementById("novaSenhaConta").value;
            const confirmarSenha = document.getElementById("confirmarNovaSenhaConta").value;
            const botaoSalvar = document.getElementById("botaoSalvarNovaSenha");

            if (novaSenha !== confirmarSenha) {
                mostrarStatusConta("As senhas não coincidem.", true);
                return;
            }
            if (!novaSenha) {
                mostrarStatusConta("Informe uma nova senha.", true);
                return;
            }

            botaoSalvar.disabled = true;
            try {
                const { error } = await supabaseClient.auth.updateUser({ password: novaSenha });
                if (error) throw error;
                formularioAlterarSenha.reset();
                formularioAlterarSenha.hidden = true;
                botaoAlterarSenha.setAttribute("aria-expanded", "false");
                mostrarStatusConta("Senha alterada com sucesso.");
            } catch (erro) {
                console.error("Erro ao alterar senha:", erro);
                mostrarStatusConta(erro.message || "Não foi possível alterar a senha.", true);
            } finally {
                botaoSalvar.disabled = false;
            }
        });
    }


    const botaoVisualizarSenha = document.querySelector(".config-senha-olho");
    if (botaoVisualizarSenha) {
        botaoVisualizarSenha.addEventListener("click", () => {
            const camposSenha = [
                document.getElementById("novaSenhaConta"),
                document.getElementById("confirmarNovaSenhaConta")
            ].filter(Boolean);
            if (!camposSenha.length) return;

            const mostrar = camposSenha[0].type === "password";
            camposSenha.forEach(campo => {
                campo.type = mostrar ? "text" : "password";
            });

            botaoVisualizarSenha.setAttribute("aria-label", mostrar ? "Ocultar senhas" : "Mostrar senhas");
            botaoVisualizarSenha.setAttribute("aria-pressed", String(mostrar));

            const iconeOlho = botaoVisualizarSenha.querySelector(".config-senha-icone-visivel");
            const iconeOlhoRiscado = botaoVisualizarSenha.querySelector(".config-senha-icone-oculto");
            if (iconeOlho && iconeOlhoRiscado) {
                iconeOlho.hidden = mostrar;
                iconeOlhoRiscado.hidden = !mostrar;
            }
        });
    }

    carregarEmailVinculado();

    if (botaoSairConfiguracoes) {
        botaoSairConfiguracoes.addEventListener("click", async function() {
            if (!confirm("Tem certeza que deseja sair?")) return;

            botaoSairConfiguracoes.disabled = true;
            try {
                if (window.maPushNotifications) {
                    try {
                        await window.maPushNotifications.desvincularDispositivo();
                    } catch (erroPush) {
                        console.warn("Não foi possível desvincular as notificações deste dispositivo antes do logout:", erroPush);
                    }
                }

                const { error } = await supabaseClient.auth.signOut();
                if (error) throw error;

                localStorage.removeItem("nomeUsuario");
                localStorage.removeItem("tipoUsuario");
                localStorage.removeItem("fotoPerfil");
                window.location.href = "index.html";
            } catch (erro) {
                console.error("Erro ao sair da conta:", erro);
                mostrarStatus("Não foi possível encerrar sua sessão. Tente novamente.", true);
                botaoSairConfiguracoes.disabled = false;
            }
        });
    }

    if (botaoExcluirConta) {
        botaoExcluirConta.addEventListener("click", async function() {
            const confirmar = confirm(
                "Deseja solicitar a exclusão da sua conta?\n\nVocê receberá um e-mail com um link de confirmação. Sua conta continuará ativa até abrir esse link. Depois da confirmação, começará o prazo de 30 dias para recuperar a conta."
            );
            if (!confirmar) return;

            botaoExcluirConta.disabled = true;
            mostrarStatus("Enviando o e-mail de confirmação da exclusão...");
            try {
                const { data, error } = await supabaseClient.functions.invoke(
                    "account-self-service",
                    { body: { action: "request_deletion" } }
                );
                if (error) {
                    let mensagem = error.message || "Falha ao comunicar com o serviço de conta.";
                    if (error.context && typeof error.context.json === "function") {
                        try {
                            const detalhe = await error.context.json();
                            if (detalhe?.error) mensagem = detalhe.error;
                        } catch (erroLeitura) {
                            console.warn("Não foi possível ler o detalhe do erro da função:", erroLeitura);
                        }
                    }
                    throw new Error(mensagem);
                }
                if (data?.error) throw new Error(data.error);
                mostrarStatus(data?.message || "Enviamos um e-mail para confirmar a solicitação. Sua conta continua ativa até a confirmação.");
            } catch (erro) {
                console.error("Erro ao solicitar exclusão da conta:", erro);
                mostrarStatus(erro.message || "Não foi possível solicitar a exclusão agora.", true);
            } finally {
                botaoExcluirConta.disabled = false;
            }
        });
    }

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
            if (!supabaseClient || !botaoEnviarFeedback) return;

            const categoria = document.getElementById("categoriaFeedback").value;
            const assunto = document.getElementById("assuntoFeedback").value.trim();
            const descricao = descricaoFeedback.value.trim();

            if (assunto.length < 3 || descricao.length < 10) {
                mostrarStatusFeedback("Confira o assunto e escreva uma descrição com pelo menos 10 caracteres.", true);
                return;
            }

            botaoEnviarFeedback.disabled = true;
            botaoEnviarFeedback.textContent = "Enviando...";
            mostrarStatusFeedback("");

            try {
                const { data, error } = await supabaseClient.rpc("submit_platform_feedback", {
                    p_category: categoria,
                    p_subject: assunto,
                    p_description: descricao
                });
                if (error) throw error;
                if (!data) throw new Error("O sistema não confirmou o recebimento do feedback.");

                formularioFeedback.reset();
                if (contagemDescricaoFeedback) contagemDescricaoFeedback.textContent = "0/2000";
                mostrarStatusFeedback("Feedback enviado com sucesso! Agradecemos por contribuir para a evolução do Matemática Avante.");
            } catch (erro) {
                console.error("Erro ao enviar feedback:", erro);
                mostrarStatusFeedback(erro.message || "Não foi possível enviar seu feedback. Tente novamente.", true);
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

    if (descricaoRelatoBug && contagemDescricaoRelatoBug) {
        descricaoRelatoBug.addEventListener("input", () => {
            contagemDescricaoRelatoBug.textContent = descricaoRelatoBug.value.length + "/1900";
        });
    }

    if (formularioRelatoBug) {
        formularioRelatoBug.addEventListener("submit", async evento => {
            evento.preventDefault();
            if (!supabaseClient || !botaoEnviarRelatoBug) return;

            const area = document.getElementById("areaRelatoBug").value;
            const assunto = document.getElementById("assuntoRelatoBug").value.trim();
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
                const { data, error } = await supabaseClient.rpc("submit_platform_feedback", {
                    p_category: "bug",
                    p_subject: assunto,
                    p_description: descricaoCompleta
                });
                if (error) throw error;
                if (!data) throw new Error("O sistema não confirmou o recebimento do relato.");

                formularioRelatoBug.reset();
                if (contagemDescricaoRelatoBug) contagemDescricaoRelatoBug.textContent = "0/1900";
                mostrarStatusRelatoBug("Relato enviado com sucesso! Obrigado por ajudar a melhorar o Matemática Avante.");
            } catch (erro) {
                console.error("Erro ao enviar relato de problema:", erro);
                mostrarStatusRelatoBug(erro.message || "Não foi possível enviar seu relato. Tente novamente.", true);
            } finally {
                botaoEnviarRelatoBug.disabled = false;
                botaoEnviarRelatoBug.textContent = "Enviar relato";
            }
        });
    }

    carregarConfiguracoes();
    carregarUsuariosBloqueados();
    if (window.lucide) lucide.createIcons();
})();