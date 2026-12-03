package br.com.criptovision.repository;

import br.com.criptovision.model.SessaoRefresh;
import br.com.criptovision.model.Usuario;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface SessaoRefreshRepository extends JpaRepository<SessaoRefresh, Long> {

    // só o ID do dono, sem carregar a entidade: a renovação descobre qual usuário
    // travar antes de abrir a transação
    @Query("SELECT s.usuario.id FROM SessaoRefresh s WHERE s.hashToken = :hash")
    Optional<Long> buscarIdDoUsuarioPorHash(@Param("hash") String hash);

    // SELECT ... FOR UPDATE: duas renovações do mesmo token não passam juntas
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM SessaoRefresh s WHERE s.hashToken = :hash")
    Optional<SessaoRefresh> bloquearPorHash(@Param("hash") String hash);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        UPDATE SessaoRefresh s
        SET s.revogadaEm = :agora
        WHERE s.familia = :familia
          AND s.revogadaEm IS NULL
        """)
    int revogarFamilia(@Param("familia") String familia, @Param("agora") LocalDateTime agora);

    // limpeza diária: as famílias que passaram do prazo máximo antes do limite
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM SessaoRefresh s WHERE s.familiaExpiraEm < :limite")
    int excluirFamiliasExpiradasAntesDe(@Param("limite") LocalDateTime limite);

    // exclusão de conta: um DELETE só, sem carregar as sessões
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM SessaoRefresh s WHERE s.usuario = :usuario")
    int excluirTodasDoUsuario(@Param("usuario") Usuario usuario);

    List<SessaoRefresh> findAllByUsuarioOrderByCriadaEmAscIdAsc(Usuario usuario);
}
