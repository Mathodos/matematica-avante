(function () {
    const estado = document.getElementById("estadoFeedbacksDev");
    const lista = document.getElementById("listaFeedbacksDev");
    const categorias = {
        sugestao: "Sugestão",
        elogio: "Elogio",
        critica: "Crítica"
    };
    const statusLabels = {
        novo: "Novo",
        visualizado: "Visualizado",
        analisado: "Analisado"
    };

    function mostrarEstado(mensagem, erro = false) {
        estado.hidden = !mensagem;
        estado.textContent = mensagem || "";
        estado.classList.toggle("erro", Boolean(erro));
    }

    function formatarData(data) {
        return new Date(data).toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function criarFeedback(feedback, usuarioId) {
        const card = document.createElement("article");
        card.className = "feedbacks-card";

        const detalhesId = "feedback-detalhes-" + feedback.id;
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "feedbacks-card-toggle";
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-controls", detalhesId);

        const cabecalho = document.createElement("div");
        cabecalho.className = "feedbacks-card-cabecalho";

        const identidade = document.createElement("div");
        identidade.className = "feedbacks-identidade";
        const autor = document.createElement("strong");
        autor.textContent = (feedback.sender_display_name || feedback.sender_username) + " (@" + feedback.sender_username + ")";
        const data = document.createElement("small");
        data.textContent = "Enviado em " + formatarData(feedback.created_at);
        identidade.append(autor, data);

        const ladoDireito = document.createElement("div");
        ladoDireito.className = "feedbacks-card-lado-direito";
        const categoria = document.createElement("span");
        categoria.className = "feedbacks-categoria";
        categoria.textContent = categorias[feedback.category] || "Feedback";
        const seta = document.createElement("i");
        seta.className = "feedbacks-card-seta";
        seta.setAttribute("data-lucide", "chevron-down");
        seta.setAttribute("aria-hidden", "true");
        ladoDireito.append(categoria, seta);
        cabecalho.append(identidade, ladoDireito);
        toggle.appendChild(cabecalho);

        const detalhes = document.createElement("div");
        detalhes.className = "feedbacks-card-detalhes";
        detalhes.id = detalhesId;
        detalhes.hidden = true;

        toggle.addEventListener("click", () => {
            const expandido = toggle.getAttribute("aria-expanded") === "true";
            toggle.setAttribute("aria-expanded", String(!expandido));
            detalhes.hidden = expandido;
        });

        const assunto = document.createElement("h3");
        assunto.textContent = feedback.subject;
        const descricao = document.createElement("p");
        descricao.className = "feedbacks-descricao";
        descricao.textContent = feedback.description;

        const rodape = document.createElement("div");
        rodape.className = "feedbacks-card-rodape";
        const dataRodape = document.createElement("span");
        dataRodape.className = "feedbacks-data";
        dataRodape.textContent = "Registro " + feedback.id.slice(0, 8);

        const seletor = document.createElement("select");
        seletor.className = "feedbacks-status";
        seletor.setAttribute("aria-label", "Status do feedback de @" + feedback.sender_username);
        Object.entries(statusLabels).forEach(([valor, rotulo]) => {
            const opcao = document.createElement("option");
            opcao.value = valor;
            opcao.textContent = rotulo;
            seletor.appendChild(opcao);
        });
        seletor.value = feedback.status;
        seletor.addEventListener("change", async () => {
            const statusAnterior = feedback.status;
            seletor.disabled = true;
            try {
                const { error } = await supabaseClient
                    .from("platform_feedback")
                    .update({
                        status: seletor.value,
                        reviewed_at: new Date().toISOString(),
                        reviewed_by: usuarioId
                    })
                    .eq("id", feedback.id);
                if (error) throw error;
                feedback.status = seletor.value;
            } catch (erro) {
                console.error("Erro ao atualizar status do feedback:", erro);
                seletor.value = statusAnterior;
                window.alert(erro.message || "Não foi possível atualizar o status.");
            } finally {
                seletor.disabled = false;
            }
        });

        rodape.append(dataRodape, seletor);
        detalhes.append(assunto, descricao, rodape);
        card.append(toggle, detalhes);
        return card;
    }

    async function carregarFeedbacks() {
        try {
            const { data: sessao, error: erroSessao } = await supabaseClient.auth.getUser();
            if (erroSessao || !sessao?.user) throw erroSessao || new Error("Entre na sua conta para continuar.");

            const { data: perfil, error: erroPerfil } = await supabaseClient
                .from("profiles")
                .select("tipo_usuario")
                .eq("id", sessao.user.id)
                .maybeSingle();
            if (erroPerfil) throw erroPerfil;
            if (perfil?.tipo_usuario !== "dev") {
                window.location.replace("chat.html");
                return;
            }

            const { data, error } = await supabaseClient
                .from("platform_feedback")
                .select("id,user_id,sender_username,sender_display_name,category,subject,description,status,created_at")
                .order("created_at", { ascending: false });
            if (error) throw error;

            lista.replaceChildren();
            if (!data || !data.length) {
                mostrarEstado("Nenhum feedback recebido até o momento.");
                return;
            }

            data.forEach(feedback => lista.appendChild(criarFeedback(feedback, sessao.user.id)));
            lista.hidden = false;
            mostrarEstado("");
            if (window.lucide) window.lucide.createIcons();
        } catch (erro) {
            console.error("Erro ao carregar feedbacks:", erro);
            mostrarEstado(erro.message || "Não foi possível carregar os feedbacks.", true);
        }
    }

    carregarFeedbacks();
    if (window.lucide) window.lucide.createIcons();
})();
