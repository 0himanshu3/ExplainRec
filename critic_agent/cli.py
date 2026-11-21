"""
Command Line Interface for LLM Critic Agent.
Features Rich terminal visualization, claim tables, score meters, and interactive Actor-Critic refinement.
"""

from __future__ import annotations
import sys
import argparse
from typing import Optional

from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.text import Text
from rich import box

from .schemas import CritiqueReport, ClaimStatus, Verdict, RefinementResult, TrajectoryStep
from .critic import CriticAgent
from .orchestrator import ActorCriticOrchestrator
from .provider import get_provider
from .evaluator import run_benchmark

console = Console()


def print_banner():
    banner = Text()
    banner.append("⚖️  LLM CRITIC AGENT ", style="bold cyan")
    banner.append("— Grounded Response Verifier & Actor-Critic Refiner\n", style="bold white")
    banner.append("Atomic Claim Decomposition • NLI Grounding • Hallucination Elimination", style="dim")
    console.print(Panel(banner, border_style="cyan", box=box.ROUNDED))


def render_critique_table(report: CritiqueReport):
    """Render the atomic claim breakdown table."""
    table = Table(
        title="🔍 Claim-by-Claim Atomic Verification",
        box=box.ROUNDED,
        header_style="bold magenta",
        expand=True,
    )
    table.add_column("#", justify="center", style="dim", width=4)
    table.add_column("Status", justify="center", width=14)
    table.add_column("Atomic Statement", style="white")
    table.add_column("Evidence Quote / Flaw", style="dim")
    table.add_column("Actionable Fix", style="yellow")

    for claim in report.atomic_claims:
        if claim.status == ClaimStatus.SUPPORTED:
            status_text = Text("✓ SUPPORTED", style="bold green")
            evidence = f"\"{claim.evidence_quote}\"" if claim.evidence_quote else "—"
            fix = "—"
        elif claim.status == ClaimStatus.CONTRADICTED:
            status_text = Text("✗ CONFLICT", style="bold red")
            evidence = f"Refutes: \"{claim.evidence_quote}\"" if claim.evidence_quote else claim.reasoning
            fix = claim.suggested_fix or "Remove claim"
        else:
            status_text = Text("? UNGROUNDED", style="bold yellow")
            evidence = "Not in context (hallucination)"
            fix = claim.suggested_fix or "Remove claim"

        table.add_row(
            str(claim.claim_id),
            status_text,
            claim.statement,
            evidence,
            fix,
        )

    console.print(table)

    # Score Summary Card
    verdict_colors = {
        Verdict.ACCEPTED: "green",
        Verdict.NEEDS_REVISION: "yellow",
        Verdict.REJECTED: "red",
    }
    v_color = verdict_colors.get(report.verdict, "white")
    
    score_content = (
        f"[bold]Verdict:[/bold] [{v_color}]{report.verdict.value}[/{v_color}]  |  "
        f"[bold]Overall Score:[/bold] {report.overall_score:.2f} / 1.00  |  "
        f"[bold]Faithfulness:[/bold] {report.faithfulness_score:.1%}  |  "
        f"[bold]Relevance:[/bold] {report.relevance_score:.1%}\n"
        f"[dim]Total Claims: {report.total_claims} (Supported: {report.supported_count}, "
        f"Contradicted: {report.contradicted_count}, Unsupported: {report.unsupported_count})[/dim]\n\n"
        f"[bold cyan]Diagnosis:[/bold cyan] {report.executive_summary}"
    )
    console.print(Panel(score_content, title="📊 Scorecard & Verdict", border_style=v_color, box=box.ROUNDED))

    if report.actionable_feedback and report.verdict != Verdict.ACCEPTED:
        fb_text = "\n".join(f"[bold yellow]{i+1}.[/bold yellow] {fb}" for i, fb in enumerate(report.actionable_feedback))
        console.print(Panel(fb_text, title="🛠️ Actionable Feedback for Generator", border_style="yellow", box=box.ROUNDED))


def run_demo(provider_name: Optional[str] = None, model: Optional[str] = None):
    """Run an end-to-end demonstration of the Actor-Critic refinement loop."""
    print_banner()
    
    context = (
        "Project Orion was an experimental space vehicle designed in 1958 by General Atomics. "
        "It was intended to be powered by nuclear pulse propulsion, detonating atomic bombs behind "
        "a heavy pusher plate. Freeman Dyson and Ted Taylor led the technical design. The project "
        "was officially terminated in 1965 primarily due to the 1963 Partial Nuclear Test Ban Treaty, "
        "which prohibited nuclear detonations in the atmosphere and outer space. Total project cost was $11 million."
    )
    
    query = "Who led Project Orion, what was its propulsion mechanism, and why was it cancelled?"
    
    flawed_initial_response = (
        "Project Orion was led by Carl Sagan and Freeman Dyson in 1958. It was designed to use "
        "ion thrusters with solar sails to reach Mars. The project was cancelled in 1965 because "
        "General Atomics went bankrupt and spent $450 million."
    )
    
    console.print(Panel(f"[bold cyan]Query:[/bold cyan] {query}\n\n[bold cyan]Reference Context:[/bold cyan]\n{context}", title="Input Setup", border_style="blue"))
    console.print(Panel(flawed_initial_response, title="🚨 Flawed Candidate LLM Response (To be evaluated)", border_style="red"))

    provider = get_provider(provider_name, model=model)
    console.print(f"[dim]Using Provider:[/dim] [bold]{provider.__class__.__name__}[/bold] (Model: {provider.model})")

    orchestrator = ActorCriticOrchestrator(provider=provider, max_iterations=3)

    console.print("\n[bold green]🚀 Running Actor-Critic Refinement Loop...[/bold green]\n")

    def on_step(step: TrajectoryStep):
        console.print(f"\n[bold magenta]════════════ ITERATION {step.iteration} ════════════[/bold magenta]")
        console.print(Panel(step.candidate_response, title=f"Candidate Draft (Iteration {step.iteration})", border_style="cyan"))
        render_critique_table(step.critique)

    result: RefinementResult = orchestrator.run(
        query=query,
        context=context,
        initial_response=flawed_initial_response,
        on_step_callback=on_step,
    )

    console.print("\n[bold green]🎉 REFINEMENT COMPLETE![/bold green]")
    final_panel = (
        f"[bold green]Final Verified Response:[/bold green]\n{result.final_response}\n\n"
        f"[dim]Total Iterations: {result.total_iterations} | Converged: {result.converged} | Final Score: {result.final_score:.2f}[/dim]"
    )
    console.print(Panel(final_panel, title="✅ Output Delivered to User", border_style="green", box=box.ROUNDED))


def run_eval(provider_name: Optional[str] = None, model: Optional[str] = None):
    """Run the benchmark evaluation harness."""
    print_banner()
    provider = get_provider(provider_name, model=model)
    critic = CriticAgent(provider=provider)
    
    console.print(f"[bold cyan]Running Grounding Benchmark Suite with {provider.__class__.__name__}...[/bold cyan]\n")
    
    benchmark_res = run_benchmark(critic)
    
    table = Table(title="📈 Benchmark Evaluation Results", box=box.ROUNDED)
    table.add_column("Domain / Scenario", style="cyan")
    table.add_column("Case Type", justify="center")
    table.add_column("Verdict", justify="center")
    table.add_column("Faithfulness", justify="right")
    table.add_column("Overall", justify="right")
    table.add_column("Claims (S/U/C)", justify="center")
    table.add_column("Result", justify="center")

    for item in benchmark_res["details"]:
        passed = item["expected_success"]
        res_text = Text("PASS", style="bold green") if passed else Text("FAIL", style="bold red")
        claims_stat = f"{item['supported']} / {item['unsupported']} / {item['contradicted']}"
        table.add_row(
            item["domain"],
            item["case_type"],
            item["verdict"],
            f"{item['faithfulness_score']:.1%}",
            f"{item['overall_score']:.2f}",
            claims_stat,
            res_text,
        )

    console.print(table)
    console.print(
        f"\n[bold]Overall Benchmark Accuracy:[/bold] "
        f"[bold green]{benchmark_res['accuracy']:.1%}[/bold green] "
        f"({benchmark_res['passed_test_cases']}/{benchmark_res['total_test_cases']} tests passed)"
    )


def run_interactive(provider_name: Optional[str] = None, model: Optional[str] = None):
    """Interactive loop where user inputs context, query, and candidate response."""
    print_banner()
    provider = get_provider(provider_name, model=model)
    orchestrator = ActorCriticOrchestrator(provider=provider)
    
    console.print("[yellow]Interactive Mode: Press Enter with blank line to submit multi-line inputs.[/yellow]\n")
    
    try:
        console.print("[bold cyan]Enter Reference Context:[/bold cyan]")
        ctx_lines = []
        while True:
            line = input()
            if not line and ctx_lines:
                break
            ctx_lines.append(line)
        context = "\n".join(ctx_lines).strip()

        console.print("\n[bold cyan]Enter User Query:[/bold cyan]")
        query = input().strip()

        console.print("\n[bold cyan]Enter Candidate Response (or leave empty to let Generator draft it):[/bold cyan]")
        cand_lines = []
        while True:
            line = input()
            if not line:
                break
            cand_lines.append(line)
        candidate = "\n".join(cand_lines).strip() or None

        console.print("\n[bold green]Starting Evaluation and Refinement...[/bold green]\n")
        
        def on_step(step: TrajectoryStep):
            console.print(f"\n[bold magenta]Iteration {step.iteration}[/bold magenta]")
            render_critique_table(step.critique)

        res = orchestrator.run(
            query=query,
            context=context,
            initial_response=candidate,
            on_step_callback=on_step,
        )
        
        console.print(Panel(res.final_response, title="Final Verified Answer", border_style="green"))
    except KeyboardInterrupt:
        console.print("\n[dim]Aborted by user.[/dim]")


def main():
    parser = argparse.ArgumentParser(description="LLM Critic Agent for Response Correctness & Grounding")
    parser.add_argument("--demo", action="store_true", help="Run the automated refinement demonstration")
    parser.add_argument("--eval", action="store_true", help="Run the benchmark test suite")
    parser.add_argument("--interactive", action="store_true", help="Run in interactive CLI mode")
    parser.add_argument("--provider", type=str, choices=["gemini", "openai", "mock"], default=None, help="Force specific LLM provider")
    parser.add_argument("--model", type=str, default=None, help="Specific model identifier (e.g. gemini-3.5-flash-lite, gemini-3.8-flash, gpt-4o-mini)")
    args = parser.parse_args()

    if args.eval:
        run_eval(args.provider, model=args.model)
    elif args.interactive:
        run_interactive(args.provider, model=args.model)
    else:
        # Default action is demo
        run_demo(args.provider, model=args.model)


if __name__ == "__main__":
    main()
